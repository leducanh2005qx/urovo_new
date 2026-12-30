using System.Net.Mail;
using System.Security.Claims;
using System.Text.RegularExpressions;
using Dapper;
using static Urovo.Api.Input;

namespace Urovo.Api;

public sealed record ContactInput(string Kind, string? ProductSlug, int? Quantity, string CustomerName,
    string? Phone, string? Email, string? Message);
public sealed record RequestUpdate(string Status, string? StaffNote);

public static partial class CustomerRequests
{
    private const string ReadSql = """
        SELECT r.id,r.kind,p.slug AS "productSlug",r.product_model AS "productModel",r.quantity,
            r.customer_name AS "customerName",r.phone,r.email,r.message,r.status,r.staff_note AS "staffNote",
            u.username AS "updatedBy",r.created_at AS "createdAt",r.updated_at AS "updatedAt"
        FROM customer_requests r LEFT JOIN products p ON p.id=r.product_id
        LEFT JOIN admin_users u ON u.id=r.updated_by
        """;

    [GeneratedRegex(@"^\+?[0-9 .()\-]{7,25}$")]
    private static partial Regex PhonePattern();

    private static void Kind(string? value) =>
        Require(value is "consultation" or "quote", "Loại yêu cầu không hợp lệ.");
    private static void Status(string? value) =>
        Require(value is "new" or "in_progress" or "completed" or "cancelled", "Trạng thái không hợp lệ.");

    public static void Map(WebApplication app, RouteGroupBuilder requests)
    {
        app.MapPost("/api/requests", Submit).RequireRateLimiting("contact")
            .WithSummary("Gửi yêu cầu tư vấn hoặc báo giá");
        requests.MapGet("", List);
        requests.MapGet("/{id:long}", async (long id, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            var row = await conn.QuerySingleOrDefaultAsync(ReadSql + " WHERE r.id=@id", new { id });
            return row is null ? Results.Problem(statusCode: 404, title: "Không tìm thấy yêu cầu.") : Results.Ok((object)row);
        });
        requests.MapPut("/{id:long}", async (long id, RequestUpdate input, ClaimsPrincipal me,
            ManagementDb db, CancellationToken ct) =>
        {
            Status(input.Status);
            await using var conn = await db.Open(ct);
            Found(await conn.ExecuteAsync("""
                UPDATE customer_requests SET status=@Status,staff_note=@note,updated_by=@actor,updated_at=now()
                WHERE id=@id
                """, new { id, input.Status, note = Optional(input.StaffNote, 4000), actor = UserId(me) }) == 1);
            return Results.NoContent();
        }).WithSummary("Cập nhật trạng thái và ghi chú nội bộ");
    }

    private static async Task<IResult> Submit(ContactInput input, ManagementDb db, CancellationToken ct)
    {
        Kind(input.Kind);
        var slug = Optional(input.ProductSlug, 80);
        var name = Required(input.CustomerName, 120);
        var phone = Optional(input.Phone, 25);
        var email = Optional(input.Email, 254);
        var message = Optional(input.Message, 3000);
        Require(phone != null || email != null, "Cần số điện thoại hoặc địa chỉ email.");
        if (phone != null)
            Require(PhonePattern().IsMatch(phone) && phone.Count(char.IsAsciiDigit) is >= 7 and <= 15,
                "Số điện thoại không hợp lệ.");
        if (email != null)
            Require(MailAddress.TryCreate(email, out var address) && address.Address == email,
                "Địa chỉ email không hợp lệ.");
        Require(input.Quantity is null or (>= 1 and <= 1000000), "Số lượng không hợp lệ.");
        Require(input.Kind != "quote" || slug != null, "Chọn sản phẩm cần báo giá.");
        await using var conn = await db.Open(ct);
        var id = await conn.ExecuteScalarAsync<long?>("""
            INSERT INTO customer_requests(kind, product_id, product_model, quantity, customer_name, phone, email, message)
            SELECT @Kind,p.id,p.model,@quantity,@name,@phone,@email,@message
            FROM (SELECT 1) AS seed LEFT JOIN visible_products p ON p.slug=@slug
            WHERE @slug IS NULL OR p.id IS NOT NULL RETURNING id
            """, new { input.Kind, slug, quantity = input.Quantity ?? (input.Kind == "quote" ? 1 : (int?)null),
                name, phone, email, message });
        Require(id.HasValue, "Sản phẩm không tồn tại hoặc đã ngừng hiển thị.", 404);
        return Results.Json(new { id, status = "new" }, statusCode: 201);
    }

    private static async Task<IResult> List(string? kind, string? status, int? page, int? pageSize,
        ManagementDb db, CancellationToken ct)
    {
        if (kind != null) Kind(kind);
        if (status != null) Status(status);
        int index = page ?? 1, size = pageSize ?? 20;
        Require(index > 0 && size is >= 1 and <= 100, "Phân trang không hợp lệ.");
        const string where = " WHERE (@kind IS NULL OR r.kind=@kind) AND (@status IS NULL OR r.status=@status)";
        await using var conn = await db.Open(ct);
        var parameters = new { kind, status, size, offset = (long)(index - 1) * size };
        using var query = await conn.QueryMultipleAsync("SELECT count(*) FROM customer_requests r" + where +
            "; " + ReadSql + where + " ORDER BY r.id DESC LIMIT @size OFFSET @offset", parameters);
        return Results.Ok(new { page = index, pageSize = size, total = await query.ReadSingleAsync<long>(),
            items = await query.ReadAsync() });
    }
}

