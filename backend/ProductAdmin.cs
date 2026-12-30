using System.Globalization;
using System.Text.Json;
using Dapper;
using Npgsql;
using static Urovo.Api.Input;

namespace Urovo.Api;

public sealed record ProductInput(string? Slug, string Model, string? DeviceType, string? Label,
    string? Description, string PrimaryCategory, string[] AdditionalCategories,
    Dictionary<string, string> Specifications, string CoverUrl, string? CoverTitle);
public sealed record ProductImageInput(string Url, string Title, string Type, int SortOrder);
public sealed record AccessoryLink(string Relation, string? ImageUrl, int SortOrder);

public static class ProductAdmin
{
    private sealed record Field(long Id, string Code, string ValueType, string? RawValue);
    private sealed record Summary(long Id, string Slug, string Model, string? DeviceType, string? Label,
        string? Description, string CoverUrl, string? CoverTitle);

    public static void Map(RouteGroupBuilder admin)
    {
        var products = admin.MapGroup("/products");
        products.MapGet("", async (ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            return await conn.QueryAsync("""
                SELECT p.slug,p.model,p.device_type AS "deviceType",p.label,
                       p.archived_at IS NOT NULL AS archived,p.updated_at AS "updatedAt",
                       a.storage_url AS "coverUrl",
                       ARRAY(SELECT c.slug FROM product_categories pc JOIN categories c ON c.id=pc.category_id
                             WHERE pc.product_id=p.id ORDER BY pc.is_primary DESC,c.slug) AS categories
                FROM products p LEFT JOIN product_assets a ON a.product_id=p.id AND a.asset_type='Ảnh đại diện'
                ORDER BY p.updated_at DESC,p.slug
                """);
        });
        products.MapGet("/{slug}", Read);
        products.MapPost("", (ProductInput input, ManagementDb db, MediaLibrary files, CancellationToken ct)
            => Save(null, input, db, files, ct));
        products.MapPut("/{slug}", (string slug, ProductInput input, ManagementDb db, MediaLibrary files, CancellationToken ct)
            => Save(slug, input, db, files, ct));
        products.MapDelete("/{slug}", (string slug, ManagementDb db, CancellationToken ct)
            => Archive(slug, true, db, ct)).WithSummary("Ẩn sản phẩm và giữ lại dữ liệu");
        products.MapPost("/{slug}/restore", (string slug, ManagementDb db, CancellationToken ct)
            => Archive(slug, false, db, ct)).WithSummary("Khôi phục sản phẩm đã ẩn");

        var images = products.MapGroup("/{slug}/images");
        images.MapGet("", async (string slug, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            var id = await ProductId(conn, slug);
            return await conn.QueryAsync("""
                SELECT id,asset_type AS type,title,storage_url AS url,sort_order AS "sortOrder"
                FROM product_assets WHERE product_id=@id AND storage_url LIKE '/uploads/urovo/%'
                ORDER BY sort_order,id
                """, new { id });
        });
        images.MapPost("", (string slug, ProductImageInput input, ManagementDb db, MediaLibrary files, CancellationToken ct)
            => SaveImage(slug, null, input, db, files, ct));
        images.MapPut("/{id:long}", (string slug, long id, ProductImageInput input, ManagementDb db, MediaLibrary files, CancellationToken ct)
            => SaveImage(slug, id, input, db, files, ct));
        images.MapDelete("/{id:long}", async (string slug, long id, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            Found(await conn.ExecuteAsync("""
                DELETE FROM product_assets WHERE product_id=(SELECT id FROM products WHERE slug=@slug)
                  AND id=@id AND asset_type <> 'Ảnh đại diện' AND storage_url LIKE '/uploads/urovo/%'
                """, new { slug, id }) == 1);
            return Results.NoContent();
        });

        var links = products.MapGroup("/{slug}/accessories");
        links.MapGet("", async (string slug, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            var id = await ProductId(conn, slug);
            return await conn.QueryAsync("""
                SELECT a.slug,a.display_name AS name,pa.relation_type AS relation,
                    pa.storage_image_url AS "imageUrl",pa.sort_order AS "sortOrder"
                FROM product_accessories pa JOIN accessories a ON a.id=pa.accessory_id
                WHERE product_id=@id ORDER BY pa.sort_order,a.slug
                """, new { id });
        });
        links.MapPut("/{accessory}", async (string slug, string accessory, AccessoryLink input, ManagementDb db,
            MediaLibrary files, CancellationToken ct) =>
        {
            Require(input.Relation is "included" or "optional" or "unknown", "Quan hệ phụ kiện không hợp lệ.");
            var url = input.ImageUrl == null ? null : files.ValidateUrl(input.ImageUrl);
            await using var conn = await db.Open(ct);
            Found(await conn.ExecuteAsync("""
                INSERT INTO product_accessories(product_id,accessory_id,relation_type,storage_image_url,sort_order)
                SELECT p.id,a.id,@Relation,@url,@SortOrder FROM products p CROSS JOIN accessories a
                WHERE p.slug=@slug AND a.slug=@accessory
                ON CONFLICT (product_id,accessory_id) DO UPDATE SET
                  relation_type=excluded.relation_type,storage_image_url=excluded.storage_image_url,
                  sort_order=excluded.sort_order,
                  image_url=CASE WHEN product_accessories.storage_image_url IS NOT DISTINCT FROM excluded.storage_image_url
                                  THEN product_accessories.image_url END
                """, new { slug, accessory, input.Relation, url, input.SortOrder }) == 1);
            return Results.NoContent();
        });
        links.MapDelete("/{accessory}", async (string slug, string accessory, ManagementDb db, CancellationToken ct) =>
        {
            await using var conn = await db.Open(ct);
            Found(await conn.ExecuteAsync("""
                DELETE FROM product_accessories WHERE product_id=(SELECT id FROM products WHERE slug=@slug)
                  AND accessory_id=(SELECT id FROM accessories WHERE slug=@accessory)
                """, new { slug, accessory }) == 1);
            return Results.NoContent();
        });
    }

    private static async Task<long> ProductId(NpgsqlConnection conn, string slug) =>
        await conn.ExecuteScalarAsync<long?>("SELECT id FROM products WHERE slug=@slug", new { slug })
        ?? throw new ApiError(404, "Không có sản phẩm này.");

    private static async Task<ProductInput> Read(string slug, ManagementDb db, CancellationToken ct)
    {
        await using var conn = await db.Open(ct);
        await using var tx = await conn.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead, ct);
        var p = await conn.QuerySingleOrDefaultAsync<Summary>("""
            SELECT p.id,p.slug,p.model,p.device_type,p.label,p.short_description AS description,
                   a.storage_url AS cover_url,a.title AS cover_title
            FROM products p JOIN product_assets a ON a.product_id=p.id AND a.asset_type='Ảnh đại diện'
            WHERE p.slug=@slug
            """, new { slug }, tx) ?? throw new ApiError(404, "Không có sản phẩm này.");
        var categories = (await conn.QueryAsync<string>("""
            SELECT c.slug FROM product_categories pc JOIN categories c ON pc.category_id=c.id
            WHERE product_id=@Id ORDER BY is_primary DESC,c.slug
            """, p, tx)).ToArray();
        var specs = await conn.QueryAsync<(string Code, string Value)>("""
            SELECT d.code,v.raw_value FROM product_spec_values v JOIN spec_definitions d ON d.id=v.spec_id
            WHERE v.product_id=@Id ORDER BY d.sort_order,d.code
            """, p, tx);
        await tx.CommitAsync(ct);
        return new(p.Slug, p.Model, p.DeviceType, p.Label, p.Description, categories[0], categories[1..],
            specs.ToDictionary(v => v.Code, v => v.Value), p.CoverUrl, p.CoverTitle);
    }

    private static async Task<IResult> Archive(string slug, bool hide, ManagementDb db, CancellationToken ct)
    {
        await using var conn = await db.Open(ct);
        Found(await conn.ExecuteAsync("""
            UPDATE products SET archived_at=CASE WHEN @hide THEN now() ELSE NULL END WHERE slug=@slug
            """, new { slug, hide }) == 1);
        return Results.NoContent();
    }

    private static async Task<IResult> Save(string? current, ProductInput input, ManagementDb db, MediaLibrary files, CancellationToken ct)
    {
        var slug = Code(current ?? input.Slug);
        Require(input.Slug == null || input.Slug == slug, "Không thể đổi đường dẫn của sản phẩm.");
        Require(input.AdditionalCategories is { Length: <= 50 }, "Gửi danh sách danh mục phụ, dùng [] nếu không có.");
        Require(input.Specifications is { Count: > 0 and <= 200 }, "Mỗi sản phẩm cần từ 1 đến 200 thông số.");
        var primary = Code(input.PrimaryCategory);
        var categories = input.AdditionalCategories.Select(Code).Append(primary).Distinct().ToArray();
        var cover = files.ValidateUrl(input.CoverUrl);
        var data = new { slug, model = Required(input.Model, 150), device = Optional(input.DeviceType, 150),
            label = Optional(input.Label, 80), description = Optional(input.Description, 3000) };
        await using var conn = await db.Open(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        var statement = current == null ? """
            INSERT INTO products(slug,model,device_type,label,short_description,status)
            VALUES (@slug,@model,@device,@label,@description,'Có thông số') RETURNING id
            """ : """
            UPDATE products SET model=@model, device_type=@device,label=@label,short_description=@description
            WHERE slug=@slug RETURNING id
            """;
        var id = await conn.ExecuteScalarAsync<long?>(statement, data, tx)
            ?? throw new ApiError(404, "Không tìm thấy sản phẩm.");
        var source = await conn.ExecuteScalarAsync<long>("""
            INSERT INTO sources(url,source_type) VALUES (@url,'manual')
            ON CONFLICT (url) DO UPDATE SET source_type='manual' RETURNING id
            """, new { url = "urn:urovo:manual:" + slug }, tx);
        await conn.ExecuteAsync("""
            INSERT INTO product_sources(product_id,source_id,source_role) VALUES (@id,@source,'manual')
            ON CONFLICT DO NOTHING
            """, new { id, source }, tx);

        await conn.ExecuteAsync("DELETE FROM product_categories WHERE product_id=@id", new { id }, tx);
        var linked = await conn.ExecuteAsync("""
            INSERT INTO product_categories(product_id,category_id,is_primary)
            SELECT @id,c.id,c.slug=@primary FROM categories c WHERE c.slug=ANY(@categories)
            """, new { id, primary, categories }, tx);
        Require(linked == categories.Length, "Có danh mục chưa tồn tại.");
        await UpdateSpecs(conn, tx, id, source, input.Specifications);

        var title = Optional(input.CoverTitle, 250) ?? data.model + " · Ảnh đại diện";
        var updated = await conn.ExecuteAsync("""
            UPDATE product_assets SET title=@title,storage_url=@cover,
                source_url=CASE WHEN storage_url=@cover THEN source_url ELSE @cover END,
                source_id=CASE WHEN storage_url=@cover THEN source_id ELSE @source END
            WHERE product_id=@id AND asset_type='Ảnh đại diện'
            """, new { id, title, cover, source }, tx);
        if (updated == 0)
            await conn.ExecuteAsync("""
                INSERT INTO product_assets(product_id,asset_type,title,source_url,storage_url,sort_order,source_id)
                VALUES (@id,'Ảnh đại diện',@title,@cover,@cover,-3,@source)
                """, new { id, title, cover, source }, tx);
        await tx.CommitAsync(ct);
        return current == null ? Results.Created("/api/products/" + slug, new { slug }) : Results.NoContent();
    }

    private static async Task UpdateSpecs(NpgsqlConnection conn, NpgsqlTransaction tx, long id, long source,
        Dictionary<string, string> specs)
    {
        var codes = specs.Keys.Select(Code).ToArray();
        var fields = (await conn.QueryAsync<Field>("""
            SELECT d.id,d.code,d.value_type,v.raw_value FROM spec_definitions d
            LEFT JOIN product_spec_values v ON v.spec_id=d.id AND v.product_id=@id
            WHERE d.code=ANY(@codes)
            """, new { id, codes }, tx)).ToArray();
        Require(fields.Length == specs.Count, "Có mã thông số chưa được định nghĩa.");
        await conn.ExecuteAsync("""
            DELETE FROM product_spec_values WHERE product_id=@id AND NOT (spec_id=ANY(@ids))
            """, new { id, ids = fields.Select(f => f.Id).ToArray() }, tx);

        foreach (var field in fields)
        {
            var value = Required(specs[field.Code], 2000);
            if (value == field.RawValue) continue; // Giữ nguồn và cấu hình nhiều phiên bản từ Excel.
            decimal? number = null;
            bool? flag = null;
            string? json = null;
            string? text = null;
            var invalid = $"Giá trị không đúng kiểu của {field.Code}.";
            switch (field.ValueType)
            {
                case "numeric":
                    Require(decimal.TryParse(value.Replace(',', '.'), NumberStyles.AllowDecimalPoint | NumberStyles.AllowLeadingSign,
                        CultureInfo.InvariantCulture, out var parsed), invalid);
                    number = parsed;
                    break;
                case "boolean":
                    Require(bool.TryParse(value, out var boolean), invalid);
                    flag = boolean;
                    break;
                case "json":
                    try { using var doc = JsonDocument.Parse(value); json = value; }
                    catch (JsonException) { throw new ApiError(400, invalid); }
                    break;
                default: text = value; break;
            }
            await conn.ExecuteAsync("""
                INSERT INTO product_spec_values(product_id,spec_id,raw_value,value_text,value_numeric,
                    value_boolean,value_json,source_id)
                VALUES (@id,@fieldId,@value,@text,@number,@flag,CAST(@json AS jsonb),@source)
                ON CONFLICT (product_id,spec_id) DO UPDATE SET raw_value=excluded.raw_value,
                    value_text=excluded.value_text,value_numeric=excluded.value_numeric,
                    value_boolean=excluded.value_boolean,value_json=excluded.value_json,source_id=excluded.source_id
                """, new { id, fieldId = field.Id, value, text, number, flag, json, source }, tx);
        }
    }

    private static async Task<IResult> SaveImage(string slug, long? id, ProductImageInput input,
        ManagementDb db, MediaLibrary files, CancellationToken ct)
    {
        Require(input.Type is "Ảnh danh mục" or "Ảnh bìa" or "Tính năng" or "Ứng dụng" or "Phụ kiện",
            "Loại ảnh không hợp lệ. Ảnh đại diện được cập nhật cùng sản phẩm.");
        await using var conn = await db.Open(ct);
        var data = new { id, productId = await ProductId(conn, slug), url = files.ValidateUrl(input.Url),
            title = Required(input.Title, 250), input.Type, input.SortOrder };
        var sql = id == null ? """
            INSERT INTO product_assets(product_id,asset_type,title,source_url,storage_url,sort_order)
            VALUES (@productId,@Type,@title,@url,@url,@SortOrder) RETURNING id
            """ : """
            UPDATE product_assets SET asset_type=@Type,title=@title,sort_order=@SortOrder,storage_url=@url,
                source_url=CASE WHEN storage_url=@url THEN source_url ELSE @url END,
                source_id=CASE WHEN storage_url=@url THEN source_id END
            WHERE product_id=@productId AND id=@id AND asset_type <> 'Ảnh đại diện'
              AND storage_url LIKE '/uploads/urovo/%' RETURNING id
            """;
        var imageId = await conn.ExecuteScalarAsync<long?>(sql, data);
        Found(imageId.HasValue);
        return id == null ? Results.Created($"/api/admin/products/{slug}/images/{imageId}", new { id = imageId })
            : Results.NoContent();
    }
}

