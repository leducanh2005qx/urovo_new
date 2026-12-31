using System.Text.RegularExpressions;
using Npgsql;

namespace Urovo.Api;

public sealed partial class Catalog(NpgsqlDataSource source)
{
    public async Task<CatalogHealth> Health(CancellationToken ct)
    {
        await using var cmd = source.CreateCommand("""
            SELECT count(*)::int, (SELECT count(*)::int FROM categories),
                count(*) FILTER (WHERE EXISTS (
                    SELECT FROM product_spec_values WHERE product_id = p.id))::int,
                count(*) FILTER (WHERE EXISTS (
                    SELECT FROM product_assets WHERE product_id = p.id
                    AND asset_type = 'Ảnh đại diện' AND storage_url LIKE '/uploads/urovo/%'))::int
            FROM visible_products p
            """);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        int total = reader.GetInt32(0), categories = reader.GetInt32(1),
            withSpecs = reader.GetInt32(2), covers = reader.GetInt32(3);
        var ready = total > 0 && categories > 0 && covers == total && withSpecs == total;
        return new(ready ? "ok" : "incomplete", total, categories, withSpecs, covers);
    }

    public async Task<List<Category>> Categories(CancellationToken ct)
    {
        await using var cmd = source.CreateCommand("""
            SELECT c.slug, c.name, parent.slug, count(p.id)::int
            FROM categories c
            LEFT JOIN categories parent ON parent.id = c.parent_id
            LEFT JOIN product_categories pc ON pc.category_id = c.id
            LEFT JOIN visible_products p ON p.id = pc.product_id
            GROUP BY c.id, parent.slug
            ORDER BY lower(unaccent(c.name)), c.slug
            """);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        List<Category> items = [];
        while (await reader.ReadAsync(ct))
            items.Add(new(reader.GetString(0), reader.GetString(1), Text(reader, 2), reader.GetInt32(3)));
        return items;
    }

    public async Task<List<SpecFilter>> Filters(string category, CancellationToken ct)
    {
        await using var cmd = source.CreateCommand("""
            SELECT d.code, d.display_name, d.unit, v.raw_value, count(*)::int
            FROM spec_definitions d JOIN product_spec_values v ON v.spec_id = d.id
            JOIN visible_products p ON p.id = v.product_id
            WHERE d.filterable AND ($1 = '' OR EXISTS (
                SELECT FROM product_categories pc JOIN categories c ON c.id = pc.category_id
                WHERE pc.product_id = v.product_id AND c.slug = $1))
            GROUP BY d.id, v.raw_value
            ORDER BY d.sort_order, d.code, min(v.value_numeric), v.raw_value
            """);
        cmd.Parameters.AddWithValue(category);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        List<SpecFilter> filters = [];
        while (await reader.ReadAsync(ct))
        {
            var code = reader.GetString(0);
            if (filters.Count == 0 || filters[^1].Code != code)
                filters.Add(new(code, reader.GetString(1), Text(reader, 2), []));
            filters[^1].Options.Add(new(reader.GetString(3), reader.GetInt32(4)));
        }
        return filters;
    }

    private const string CardSql = """
        SELECT p.slug, p.model, p.device_type, p.label, p.short_description, category.slug AS primary_category,
               cover.storage_url, cover.title
        FROM visible_products p
        JOIN product_categories primary_link ON primary_link.product_id = p.id AND primary_link.is_primary
        JOIN categories category ON category.id = primary_link.category_id
        LEFT JOIN product_assets cover ON cover.product_id = p.id AND cover.asset_type = 'Ảnh đại diện'
            AND cover.storage_url LIKE '/uploads/urovo/%'
        """;

    public async Task<ProductPage> Products(ProductQuery q, CancellationToken ct)
    {
        var page = q.Page ?? 1;
        var size = q.PageSize ?? 12;
        // EXISTS giữ mỗi sản phẩm một lần kể cả khi thuộc nhiều danh mục.
        // Tách tổng số khỏi trang kết quả để vẫn trả đúng tổng khi trang trống.
        await using var cmd = source.CreateCommand($"""
            WITH matches AS (
                SELECT p.slug, CASE WHEN lower(p.model) = lower($1) OR p.slug = lower($1) THEN 0
                                   WHEN starts_with(lower(p.model), lower($1)) THEN 1 ELSE 2 END AS rank
                FROM visible_products p
                WHERE ($1 = '' OR strpos(lower(unaccent(concat_ws(' ', p.model, p.slug, p.device_type,
                    p.short_description))), lower(unaccent($1))) > 0
                    OR EXISTS (SELECT FROM product_categories pc JOIN categories c ON c.id = pc.category_id
                        WHERE pc.product_id = p.id AND strpos(lower(unaccent(c.name)),lower(unaccent($1))) > 0))
                  AND ($2 = '' OR EXISTS (
                    SELECT FROM product_categories pc JOIN categories c ON c.id = pc.category_id
                    WHERE pc.product_id = p.id AND c.slug = $2))
                  AND ($3 = '' OR EXISTS (
                    SELECT FROM product_spec_values v JOIN spec_definitions d ON d.id = v.spec_id
                    WHERE v.product_id = p.id AND d.filterable AND d.code = $3 AND v.raw_value = $4))
            ), cards AS (
                {CardSql}
            ), selected AS (
                SELECT c.*, m.rank FROM matches m JOIN cards c ON c.slug = m.slug
                ORDER BY m.rank, c.slug LIMIT $5 OFFSET $6
            )
            SELECT s.*, t.total FROM (SELECT count(*)::int AS total FROM matches) t
            LEFT JOIN selected s ON true ORDER BY s.rank, s.slug
            """);
        cmd.Parameters.AddWithValue(q.Q?.Trim().Normalize() ?? "");
        cmd.Parameters.AddWithValue(q.Category?.Trim() ?? "");
        cmd.Parameters.AddWithValue(q.Spec?.Trim() ?? "");
        cmd.Parameters.AddWithValue(q.Value?.Trim() ?? "");
        cmd.Parameters.AddWithValue(size);
        cmd.Parameters.AddWithValue((long)(page - 1) * size);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        List<ProductCard> items = [];
        int total = 0;
        while (await reader.ReadAsync(ct))
        {
            total = reader.GetInt32(reader.GetOrdinal("total"));
            if (!reader.IsDBNull(0)) items.Add(ReadCard(reader));
        }
        return new(page, size, total, (int)Math.Ceiling((double)total / size), items);
    }

    public async Task<List<ShowcaseProduct>> Showcase(CancellationToken ct)
    {
        // Đọc các tập kết quả trong một lượt truy vấn. Giữ đủ danh mục phụ của K388 Pro
        // mà không nhân số hàng theo tích số danh mục và số thuộc tính.
        await using var batch = source.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand(CardSql + " ORDER BY p.id"));
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            SELECT DISTINCT ON (p.id) p.slug, asset.storage_url
            FROM visible_products p
            JOIN product_assets asset ON asset.product_id = p.id
            WHERE asset.asset_type = 'Ảnh danh mục'
            ORDER BY p.id, asset.sort_order, asset.id
            """));
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            SELECT p.slug, c.slug
            FROM visible_products p
            JOIN product_categories pc ON pc.product_id = p.id
            JOIN categories c ON pc.category_id = c.id
            """));
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            SELECT p.slug, d.code, d.display_name, d.unit, v.raw_value
            FROM visible_products p
            JOIN product_spec_values v ON v.product_id = p.id
            JOIN spec_definitions d ON d.id = v.spec_id
            WHERE d.filterable
            ORDER BY d.sort_order, d.code
            """));

        await using var rows = await batch.ExecuteReaderAsync(ct);
        Dictionary<string, ShowcaseProduct> products = [];
        while (await rows.ReadAsync(ct))
        {
            var card = ReadCard(rows);
            products[card.Slug] = new ShowcaseProduct(card);
        }

        await rows.NextResultAsync(ct);
        while (await rows.ReadAsync(ct))
            if (products.TryGetValue(rows.GetString(0), out var menuItem))
                menuItem.MenuImage = LocalImage(rows, 1);

        await rows.NextResultAsync(ct);
        while (await rows.ReadAsync(ct))
            if (products.TryGetValue(rows.GetString(0), out var item))
                item.Categories.Add(rows.GetString(1));

        await rows.NextResultAsync(ct);
        while (await rows.ReadAsync(ct))
            if (products.TryGetValue(rows.GetString(0), out var product))
                product.Attributes.Add(new(rows.GetString(1), rows.GetString(2),
                    Text(rows, 3), rows.GetString(4)));

        return products.Values.ToList();
    }

    public async Task<ProductDetails?> Details(string slug, CancellationToken ct)
    {
        // Một lượt đến PostgreSQL, mỗi tập kết quả giữ đúng thứ tự của riêng nó.
        await using var batch = source.CreateBatch();
        void Add(string sql)
        {
            var cmd = new NpgsqlBatchCommand(sql);
            cmd.Parameters.AddWithValue(slug);
            batch.BatchCommands.Add(cmd);
        }

        Add(CardSql + " WHERE p.slug = $1");
        Add("""
            SELECT c.slug, c.name, pc.is_primary
            FROM product_categories pc JOIN categories c ON c.id = pc.category_id
            WHERE pc.product_id = (SELECT id FROM products WHERE slug = $1)
            ORDER BY pc.is_primary DESC, c.slug
            """);
        Add("""
            SELECT d.code, d.display_name, d.group_name, d.unit, v.raw_value, v.value_numeric
            FROM product_spec_values v JOIN spec_definitions d ON d.id = v.spec_id
            WHERE v.product_id = (SELECT id FROM products WHERE slug = $1)
            ORDER BY d.sort_order, d.code
            """);
        Add("""
            SELECT storage_url, title, asset_type
            FROM product_assets
            WHERE product_id = (SELECT id FROM products WHERE slug = $1)
                AND storage_url LIKE '/uploads/urovo/%'
            ORDER BY sort_order, id
            """);
        Add("""
            SELECT a.slug, a.display_name, pa.relation_type, pa.storage_image_url
            FROM product_accessories pa JOIN accessories a ON pa.accessory_id = a.id
            WHERE pa.product_id = (SELECT id FROM products WHERE slug = $1)
            ORDER BY pa.sort_order, a.slug
            """);

        await using var r = await batch.ExecuteReaderAsync(ct);
        if (!await r.ReadAsync(ct)) return null;
        var product = new ProductDetails(ReadCard(r));
        await r.NextResultAsync(ct);
        while (await r.ReadAsync(ct))
            product.Categories.Add(new(r.GetString(0), r.GetString(1), r.GetBoolean(2)));
        await r.NextResultAsync(ct);
        while (await r.ReadAsync(ct))
            product.Specifications.Add(new(r.GetString(0), r.GetString(1), Text(r, 2),
                Text(r, 3), r.GetString(4), r.IsDBNull(5) ? null : r.GetDecimal(5)));
        await r.NextResultAsync(ct);
        while (await r.ReadAsync(ct))
            if (LocalImage(r, 0) is { } url)
                product.Images.Add(new(url, Text(r, 1) ?? product.Model, r.GetString(2)));
        await r.NextResultAsync(ct);
        while (await r.ReadAsync(ct))
            product.Accessories.Add(new(r.GetString(0), r.GetString(1), r.GetString(2), LocalImage(r, 3)));
        return product;
    }

    private static ProductCard ReadCard(NpgsqlDataReader r) =>
        new(r.GetString(0), r.GetString(1), Text(r, 2), Text(r, 3), Text(r, 4), r.GetString(5),
            LocalImage(r, 6) is { } url ? new(url, Text(r, 7) ?? r.GetString(1), "Ảnh đại diện") : null);

    private static string? Text(NpgsqlDataReader r, int index) => r.IsDBNull(index) ? null : r.GetString(index);

    // Không dùng URL trang hãng để thay thế ảnh chưa nhập.
    private static string? LocalImage(NpgsqlDataReader r, int index) =>
        Text(r, index) is { } url && LocalPath().IsMatch(url) ? url : null;

    [GeneratedRegex(@"\A/uploads/urovo/(?:[a-zA-Z0-9_-]+/)+[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|gif|avif|svg)\z", RegexOptions.IgnoreCase)]
    private static partial Regex LocalPath();
}

