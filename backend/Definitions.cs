using Dapper;
using Npgsql;
using static Urovo.Api.Input;

namespace Urovo.Api;

public sealed record CategoryInput(string? Slug, string Name, string? ParentSlug);
public sealed record SpecInput(string? Code, string Name, string? Unit, string? Group, string ValueType,
    bool Filterable, int SortOrder);
public sealed record AccessoryInput(string? Slug, string Name);

public static class Definitions
{
    public static void Map(RouteGroupBuilder admin)
    {
        var categories = admin.MapGroup("/categories");
        categories.MapGet("", (Catalog db, CancellationToken ct) => db.Categories(ct));
        categories.MapPost("", (CategoryInput input, ManagementDb db, CancellationToken ct) =>
            SaveCategory(null, input, db, ct));
        categories.MapPut("/{slug}", (string slug, CategoryInput input, ManagementDb db, CancellationToken ct) =>
            SaveCategory(slug, input, db, ct));
        categories.MapDelete("/{slug}", async (string slug, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            await using var tx = await conn.BeginTransactionAsync(ct);
            var id = await conn.ExecuteScalarAsync<long?>("SELECT id FROM categories WHERE slug=@slug FOR UPDATE", new { slug }, tx);
            Found(id.HasValue);
            Require(!await conn.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT FROM categories WHERE parent_id=@id)
                    OR EXISTS(SELECT FROM product_categories WHERE category_id=@id)
                """, new { id }, tx), "Danh mục vẫn còn sản phẩm hoặc danh mục con.", 409);
            await conn.ExecuteAsync("DELETE FROM categories WHERE id=@id", new { id }, tx);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        });

        var specs = admin.MapGroup("/specs");
        specs.MapGet("", async (ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            return await conn.QueryAsync<SpecInput>("""
                SELECT code,display_name AS name,unit,group_name AS "group",value_type,filterable,sort_order
                FROM spec_definitions ORDER BY sort_order,code
                """);
        });
        specs.MapPost("", (SpecInput input, ManagementDb db, CancellationToken ct) =>
            SaveSpec(null, input, db, ct));
        specs.MapPut("/{code}", (string code, SpecInput input, ManagementDb db, CancellationToken ct) =>
            SaveSpec(code, input, db, ct));
        specs.MapDelete("/{code}", (string code, ManagementDb db, CancellationToken ct) =>
            DeleteUnused(db, "SELECT id FROM spec_definitions WHERE code=@key FOR UPDATE",
                "SELECT EXISTS(SELECT FROM product_spec_values WHERE spec_id=@id)",
                "DELETE FROM spec_definitions WHERE id=@id", code, ct));

        var accessories = admin.MapGroup("/accessories");
        accessories.MapGet("", async (ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            return await conn.QueryAsync<AccessoryInput>("SELECT slug,display_name AS name FROM accessories ORDER BY slug");
        });
        accessories.MapPost("", async (AccessoryInput input, ManagementDb db, CancellationToken ct) =>
        {
            var slug = Code(input.Slug);
            var name = Required(input.Name, 200);
            await using var conn = await db.Open(ct);
            await conn.ExecuteAsync("INSERT INTO accessories(slug,display_name) VALUES (@slug,@name)", new { slug, name });
            return Results.Created($"/api/admin/accessories/{slug}", new { slug, name });
        });
        accessories.MapPut("/{slug}", async (string slug, AccessoryInput input, ManagementDb db, CancellationToken ct) =>
        {
            Require(input.Slug == null || slug == input.Slug, "Không thể đổi mã phụ kiện.");
            await using var conn = await db.Open(ct);
            Found(await conn.ExecuteAsync("UPDATE accessories SET display_name=@name WHERE slug=@slug",
                new { name = Required(input.Name, 200), slug }) == 1);
            return Results.NoContent();
        });
        accessories.MapDelete("/{slug}", (string slug, ManagementDb db, CancellationToken ct) =>
            DeleteUnused(db, "SELECT id FROM accessories WHERE slug=@key FOR UPDATE",
                "SELECT EXISTS(SELECT FROM product_accessories WHERE accessory_id=@id)",
                "DELETE FROM accessories WHERE id=@id", slug, ct));
    }

    private static async Task<IResult> DeleteUnused(ManagementDb db, string find, string referenced,
        string delete, string key, CancellationToken ct)
    {
        await using var conn = await db.Open(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        var id = await conn.ExecuteScalarAsync<long?>(find, new { key }, tx);
        Found(id.HasValue);
        Require(!await conn.ExecuteScalarAsync<bool>(referenced, new { id }, tx), "Vẫn có sản phẩm sử dụng bản ghi này.", 409);
        await conn.ExecuteAsync(delete, new { id }, tx);
        await tx.CommitAsync(ct);
        return Results.NoContent();
    }

    private static async Task<IResult> SaveCategory(string? current, CategoryInput input, ManagementDb db, CancellationToken ct)
    {
        var slug = Code(current ?? input.Slug);
        Require(input.Slug == null || input.Slug == slug, "Không thể đổi mã danh mục.");
        var name = Required(input.Name, 150);
        await using var conn = await db.Open(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        await conn.ExecuteAsync("LOCK TABLE categories IN SHARE ROW EXCLUSIVE MODE", transaction: tx);
        long? parent = null;
        if (input.ParentSlug != null)
        {
            parent = await conn.ExecuteScalarAsync<long?>("SELECT id FROM categories WHERE slug=@ParentSlug", input, tx);
            Require(parent.HasValue, "Không tồn tại danh mục cha.");
            var cyclic = await conn.ExecuteScalarAsync<bool>("""
                WITH RECURSIVE ancestors AS (
                    SELECT id,slug,parent_id FROM categories WHERE id=@parent
                    UNION
                    SELECT c.id,c.slug,c.parent_id FROM categories c JOIN ancestors a ON a.parent_id=c.id
                ) SELECT EXISTS(SELECT FROM ancestors WHERE slug=@slug)
                """, new { parent, slug }, tx);
            Require(!cyclic, "Danh mục cha tạo thành vòng lặp.");
        }
        var sql = current == null
            ? "INSERT INTO categories(slug,name,parent_id) VALUES (@slug,@name,@parent)"
            : "UPDATE categories SET name=@name,parent_id=@parent WHERE slug=@slug";
        Found(await conn.ExecuteAsync(sql, new { slug, name, parent }, tx) == 1);
        await tx.CommitAsync(ct);
        return current == null ? Results.Created($"/api/admin/categories/{slug}", new { slug }) : Results.NoContent();
    }

    private static async Task<IResult> SaveSpec(string? current, SpecInput input, ManagementDb db, CancellationToken ct)
    {
        var code = Code(current ?? input.Code);
        Require(input.Code == null || input.Code == code, "Không thể đổi mã thông số.");
        Require(input.ValueType is "text" or "numeric" or "boolean" or "json", "Kiểu thông số không hợp lệ.");
        await using var conn = await db.Open(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        if (current != null)
        {
            var type = await conn.QuerySingleOrDefaultAsync<string>(
                "SELECT value_type FROM spec_definitions WHERE code=@code FOR UPDATE", new { code }, tx);
            Found(type != null);
            Require(input.ValueType == type, "Giữ nguyên kiểu dữ liệu của thông số đang có.", 409);
        }
        var sql = current == null ? """
            INSERT INTO spec_definitions(code,display_name,unit,group_name,value_type,filterable,sort_order)
            VALUES (@code,@name,@unit,@groupName,@ValueType,@Filterable,@SortOrder)
            """ : """
            UPDATE spec_definitions SET display_name=@name,unit=@unit,group_name=@groupName,
                filterable=@Filterable,sort_order=@SortOrder WHERE code=@code
            """;
        await conn.ExecuteAsync(sql, new { code, name = Required(input.Name, 150), unit = Optional(input.Unit, 40),
            groupName = Optional(input.Group, 100), input.ValueType, input.Filterable, input.SortOrder }, tx);
        await tx.CommitAsync(ct);
        return current == null ? Results.Created($"/api/admin/specs/{code}", new { code }) : Results.NoContent();
    }
}

