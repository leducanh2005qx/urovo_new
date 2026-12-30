using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Npgsql;
using static Urovo.Api.Input;

namespace Urovo.Api;

public sealed class SessionHandler(IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger, System.Text.Encodings.Web.UrlEncoder encoder, ManagementDb database)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public static byte[] Digest(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Path.StartsWithSegments("/api/admin")) return AuthenticateResult.NoResult();
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) || header.Length != 50)
            return AuthenticateResult.NoResult();
        var digest = Digest(header[7..]);
        await using var conn = await database.Open(Context.RequestAborted);
        var actor = await conn.QuerySingleOrDefaultAsync<Actor>("""
            SELECT u.id, u.username, u.role FROM admin_sessions s JOIN admin_users u ON u.id=s.user_id
            WHERE s.token_hash=@digest AND s.expires_at > now() AND u.enabled
            """, new { digest });
        if (actor == null) return AuthenticateResult.Fail("Phiên đăng nhập không còn hiệu lực.");
        var principal = new ClaimsPrincipal(new ClaimsIdentity([
            new Claim(ClaimTypes.NameIdentifier, actor.Id.ToString()),
            new Claim(ClaimTypes.Name, actor.Username),
            new Claim(ClaimTypes.Role, actor.Role)
        ], Scheme.Name));
        return AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.Headers.WWWAuthenticate = "Bearer";
        return base.HandleChallengeAsync(properties);
    }
}

public sealed record Actor(long Id, string Username, string Role);
public sealed record LoginInput(string Username, string Password);
public sealed record LoginResponse(string AccessToken, string TokenType, DateTime ExpiresAt, Actor User);
public sealed record NewUser(string Username, string Password, string Role);
public sealed record AccountUpdate(string Role, bool? Enabled, string? NewPassword);
public sealed record PasswordChange(string CurrentPassword, string NewPassword);

public sealed class Accounts(ManagementDb database, IPasswordHasher<string> hasher)
{
    private sealed record Credentials(long Id, string Username, string Role, string PasswordHash, bool Enabled);
    private readonly string dummy = hasher.HashPassword("unused", Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));

    private static string Username(string? name)
    {
        var value = Required(name, 60).ToLowerInvariant();
        Require(value.Length >= 3, "Tên đăng nhập cần ít nhất 3 ký tự.");
        return Code(value);
    }

    private string Hash(string name, string? password)
    {
        Require(!string.IsNullOrWhiteSpace(password) && password.Length is >= 12 and <= 128,
            "Mật khẩu cần từ 12 đến 128 ký tự.");
        return hasher.HashPassword(name, password);
    }

    private static void CheckRole(string? role) =>
        Require(role is "admin" or "editor" or "sales", "Vai trò không hợp lệ.");

    public async Task Bootstrap(string? secret)
    {
        await using var conn = await database.Open(CancellationToken.None);
        if (await conn.ExecuteScalarAsync<bool>("SELECT EXISTS(SELECT 1 FROM admin_users)")) return;
        if (string.IsNullOrEmpty(secret))
            throw new InvalidOperationException("Chưa có tài khoản quản trị. Cấu hình Urovo__AdminPassword khi khởi tạo.");
        await conn.ExecuteAsync("""
            INSERT INTO admin_users(username, password_hash, role) VALUES ('admin', @hash, 'admin')
            ON CONFLICT (username) DO NOTHING
            """, new { hash = Hash("admin", secret) });
    }

    private async Task<IResult> Login(LoginInput input, CancellationToken ct)
    {
        var name = Username(input.Username);
        Require(input.Password is { Length: > 0 and <= 128 }, "Thiếu mật khẩu hoặc mật khẩu quá dài.");
        await using var conn = await database.Open(ct);
        var user = await conn.QuerySingleOrDefaultAsync<Credentials>("""
            SELECT id, username, role, password_hash, enabled FROM admin_users WHERE username=@name
            """, new { name });
        var check = hasher.VerifyHashedPassword(name, user?.PasswordHash ?? dummy, input.Password);
        Require(user is { Enabled: true } && check != PasswordVerificationResult.Failed,
            "Tên đăng nhập hoặc mật khẩu không đúng.", 401);

        var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        await using var tx = await conn.BeginTransactionAsync(ct);
        // Không tạo phiên cũ xen giữa thao tác đổi mật khẩu hoặc khóa tài khoản.
        var valid = await conn.ExecuteScalarAsync<long?>("""
            SELECT id FROM admin_users WHERE id=@Id AND password_hash=@PasswordHash AND enabled AND role=@Role FOR UPDATE
            """, user, tx);
        Require(valid.HasValue, "Tài khoản đã thay đổi. Đăng nhập lại.", 401);
        await conn.ExecuteAsync("DELETE FROM admin_sessions WHERE expires_at <= now()", transaction: tx);
        var expiresAt = await conn.ExecuteScalarAsync<DateTime>("""
            INSERT INTO admin_sessions(token_hash,user_id,expires_at)
            VALUES (@digest,@Id,now()+interval '8 hours') RETURNING expires_at
            """, new { digest = SessionHandler.Digest(token), user.Id }, tx);
        await tx.CommitAsync(ct);
        return Results.Ok(new LoginResponse(token, "Bearer", expiresAt, new Actor(user.Id, name, user.Role)));
    }

    public static void Map(WebApplication app, RouteGroupBuilder admin)
    {
        app.MapPost("/api/admin/login", (LoginInput input, Accounts accounts, CancellationToken ct)
            => accounts.Login(input, ct)).RequireRateLimiting("login").Produces<LoginResponse>()
            .ProducesProblem(401).WithSummary("Đăng nhập quản trị");
        admin.MapGet("/me", (ClaimsPrincipal me) => new Actor(UserId(me), me.Identity!.Name!,
            me.FindFirstValue(ClaimTypes.Role)!));
        admin.MapPost("/logout", async (HttpRequest request, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            var digest = SessionHandler.Digest(request.Headers.Authorization.ToString()[7..]);
            await conn.ExecuteAsync("DELETE FROM admin_sessions WHERE token_hash=@digest", new { digest });
            return Results.NoContent();
        });
        admin.MapPut("/password", async (PasswordChange input, ClaimsPrincipal me, Accounts accounts,
            ManagementDb db, CancellationToken ct) =>
        {
            var id = UserId(me);
            Require(input.CurrentPassword is { Length: > 0 and <= 128 } && input.CurrentPassword != input.NewPassword,
                "Kiểm tra mật khẩu hiện tại và mật khẩu mới.");
            await using var conn = await db.Open(ct);
            await using var tx = await conn.BeginTransactionAsync(ct);
            var oldHash = await conn.QuerySingleAsync<string>("SELECT password_hash FROM admin_users WHERE id=@id FOR UPDATE", new { id }, tx);
            var name = me.Identity!.Name!;
            Require(accounts.Verify(name, oldHash, input.CurrentPassword), "Mật khẩu hiện tại không đúng.", 403);
            await conn.ExecuteAsync("UPDATE admin_users SET password_hash=@hash WHERE id=@id",
                new { id, hash = accounts.Hash(name, input.NewPassword) }, tx);
            await Revoke(conn, tx, id);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        }).RequireRateLimiting("login");

        var users = admin.MapGroup("/users").RequireAuthorization("users");
        users.MapGet("", async (ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            return await conn.QueryAsync("SELECT id,username,role,enabled,created_at AS \"createdAt\" FROM admin_users ORDER BY id");
        });
        users.MapPost("", async (NewUser input, ManagementDb db, Accounts accounts, CancellationToken ct) =>
        {
            CheckRole(input.Role);
            var name = Username(input.Username);
            await using var conn = await db.Open(ct);
            var id = await conn.ExecuteScalarAsync<long>("""
                INSERT INTO admin_users(username,password_hash,role) VALUES (@name,@hash,@Role) RETURNING id
                """, new { name, hash = accounts.Hash(name, input.Password), input.Role });
            return Results.Created($"/api/admin/users/{id}", new Actor(id, name, input.Role));
        });
        users.MapPut("/{id:long}", async (long id, AccountUpdate input, ClaimsPrincipal me, ManagementDb db,
            Accounts accounts, CancellationToken ct) =>
        {
            Require(id != UserId(me), "Không thể tự thay đổi quyền hoặc tự khóa tài khoản.", 409);
            CheckRole(input.Role);
            Require(input.Enabled.HasValue, "Cần khai báo trạng thái tài khoản.");
            await using var conn = await db.Open(ct);
            await using var tx = await conn.BeginTransactionAsync(ct);
            // Khóa các thay đổi quyền để hai quản trị viên không thể đồng thời vô hiệu hóa nhau.
            await conn.ExecuteAsync("LOCK TABLE admin_users IN SHARE ROW EXCLUSIVE MODE", transaction: tx);
            Require(await conn.ExecuteScalarAsync<bool>(
                "SELECT EXISTS(SELECT FROM admin_users WHERE id=@actor AND role='admin' AND enabled)",
                new { actor = UserId(me) }, tx), "Quyền quản trị đã thay đổi.", 403);
            var name = await conn.QuerySingleOrDefaultAsync<string>("SELECT username FROM admin_users WHERE id=@id", new { id }, tx);
            Found(name != null);
            var hash = input.NewPassword == null ? null : accounts.Hash(name!, input.NewPassword);
            await conn.ExecuteAsync("""
                UPDATE admin_users SET role=@Role, enabled=@Enabled, password_hash=coalesce(@hash,password_hash)
                WHERE id=@id
                """, new { id, input.Role, input.Enabled, hash }, tx);
            await Revoke(conn, tx, id);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        });
    }

    private bool Verify(string username, string hash, string password) =>
        hasher.VerifyHashedPassword(username, hash, password) != PasswordVerificationResult.Failed;

    private static Task Revoke(NpgsqlConnection conn, NpgsqlTransaction tx, long id) =>
        conn.ExecuteAsync("DELETE FROM admin_sessions WHERE user_id=@id", new { id }, tx);
}

