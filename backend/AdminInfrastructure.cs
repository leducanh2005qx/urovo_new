using System.Diagnostics.CodeAnalysis;
using System.Security.Claims;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Dapper;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Identity;
using Npgsql;

namespace Urovo.Api;

public sealed class ManagementDb(string connection) : IAsyncDisposable
{
    private readonly NpgsqlDataSource source = NpgsqlDataSource.Create(connection);
    public ValueTask<NpgsqlConnection> Open(CancellationToken ct) => source.OpenConnectionAsync(ct);
    public ValueTask DisposeAsync() => source.DisposeAsync();
}

public sealed class ApiError(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
}

public static partial class Input
{
    [GeneratedRegex("^[a-z0-9][a-z0-9_-]{0,79}$")]
    private static partial Regex Identifier();

    public static void Require([DoesNotReturnIf(false)] bool valid, string message, int status = 400)
    {
        if (!valid) throw new ApiError(status, message);
    }

    public static string Code(string? value)
    {
        Require(value != null && Identifier().IsMatch(value) && !value.Contains('\n'),
            "Mã cần 1–80 ký tự chữ thường, số, dấu gạch ngang hoặc gạch dưới.");
        return value;
    }

    public static string? Optional(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        Require(value.Length <= max && !value.Contains('\0'), $"Nội dung không hợp lệ hoặc vượt quá {max} ký tự.");
        return value.Trim();
    }

    public static string Required(string? value, int max) =>
        Optional(value, max) ?? throw new ApiError(400, "Thiếu nội dung bắt buộc.");

    public static void Found(bool exists) => Require(exists, "Không tìm thấy bản ghi.", 404);
    public static long UserId(ClaimsPrincipal user) => long.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
}

public static class AdminInfrastructure
{
    public static void AddManagement(this WebApplicationBuilder builder, string publicDir)
    {
        var config = builder.Configuration;
        var root = builder.Environment.ContentRootPath;
        var writer = config.GetConnectionString("Management");
        if (string.IsNullOrWhiteSpace(writer))
        {
            if (!string.IsNullOrWhiteSpace(config.GetConnectionString("Catalog")))
                throw new InvalidOperationException("Cần cấu hình ConnectionStrings__Management cùng với Catalog.");
            writer = new NpgsqlConnectionStringBuilder
            {
                Host = "127.0.0.1", Port = 55432, Database = "urovo_catalog",
                Username = "urovo_writer", Password = File.ReadAllText(Path.GetFullPath("../.local/pg-writer", root)).Trim(),
                Timeout = 5, CommandTimeout = 15
            }.ConnectionString;
        }

        DefaultTypeMap.MatchNamesWithUnderscores = true;
        builder.Services.AddSingleton(_ => new ManagementDb(writer));
        builder.Services.AddSingleton(_ => new MediaLibrary(publicDir));
        builder.Services.Configure<PasswordHasherOptions>(o => o.IterationCount = 220000);
        builder.Services.AddSingleton<IPasswordHasher<string>, PasswordHasher<string>>();
        builder.Services.AddSingleton<Accounts>();
        builder.Services.AddAuthentication("Bearer")
            .AddScheme<AuthenticationSchemeOptions, SessionHandler>("Bearer", null);
        builder.Services.AddAuthorization(options =>
        {
            options.AddPolicy("users", p => p.RequireRole("admin"));
            options.AddPolicy("catalog", p => p.RequireRole("admin", "editor"));
            options.AddPolicy("requests", p => p.RequireRole("admin", "sales"));
        });
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            foreach (var policy in new[] { "login", "contact" })
                options.AddPolicy(policy, ctx => RateLimitPartition.GetFixedWindowLimiter(
                    ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = policy == "login" ? 12 : 6, Window = TimeSpan.FromMinutes(1)
                    }));
        });
    }

    public static async Task UseManagement(this WebApplication app)
    {
        var secret = app.Configuration["Urovo:AdminPassword"];
        if (string.IsNullOrEmpty(secret) && string.IsNullOrWhiteSpace(app.Configuration.GetConnectionString("Management")))
        {
            var path = Path.GetFullPath("../.local/admin-password", app.Environment.ContentRootPath);
            if (File.Exists(path)) secret = File.ReadAllText(path).Trim();
        }
        await app.Services.GetRequiredService<Accounts>().Bootstrap(secret);
        app.UseRouting();
        app.Use(async (ctx, next) =>
        {
            var path = ctx.Request.Path;
            if (path.StartsWithSegments("/api/admin") || path.StartsWithSegments("/api/requests"))
            {
                ctx.Response.Headers.CacheControl = "no-store";
                var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
                if (limit is { IsReadOnly: false })
                    limit.MaxRequestBodySize = path.StartsWithSegments("/api/admin/media", out var rest)
                        && (rest == "" || rest == "/") ? MediaLibrary.MaxBytes + 65536 : 256 * 1024;
            }
            try { await next(ctx); }
            catch (ApiError e) { await Results.Problem(statusCode: e.Status, title: e.Message).ExecuteAsync(ctx); }
            catch (PostgresException e) when (e.SqlState is "23503" or "23505" or "40001" or "40P01")
            {
                var message = e.SqlState switch
                {
                    "23503" => "Bản ghi đang được sử dụng hoặc tham chiếu không còn tồn tại.",
                    "23505" => "Mã hoặc liên kết đã tồn tại.",
                    _ => "Dữ liệu vừa thay đổi. Vui lòng tải lại và thử lại."
                };
                await Results.Problem(statusCode: 409, title: message).ExecuteAsync(ctx);
            }
            catch (BadHttpRequestException e)
            {
                await Results.Problem(statusCode: e.StatusCode, title: "Nội dung yêu cầu không hợp lệ hoặc quá lớn.").ExecuteAsync(ctx);
            }
        });
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseAuthorization();

        var admin = app.MapGroup("/api/admin").RequireAuthorization();
        Accounts.Map(app, admin);
        var catalog = admin.MapGroup("").RequireAuthorization("catalog");
        Definitions.Map(catalog);
        ProductAdmin.Map(catalog);
        MediaLibrary.Map(app, catalog);
        CustomerRequests.Map(app, admin.MapGroup("/requests").RequireAuthorization("requests"));
    }
}

