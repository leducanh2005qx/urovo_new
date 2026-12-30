-- Kiểm tra trên PostgreSQL sau khi nạp cả dữ liệu và ảnh.
DO $$
DECLARE
    invalid_slugs text;
BEGIN
    IF NOT EXISTS (SELECT FROM products) OR NOT EXISTS (SELECT FROM spec_definitions) THEN
        RAISE EXCEPTION 'Danh mục trống';
    END IF;

    SELECT string_agg(p.slug, ', ' ORDER BY p.slug) INTO invalid_slugs
    FROM products p
    WHERE (SELECT count(*) FROM product_categories WHERE product_id = p.id AND is_primary) <> 1
       OR NOT EXISTS (SELECT FROM product_sources WHERE product_id = p.id)
       OR NOT EXISTS (SELECT FROM product_spec_values WHERE product_id = p.id)
       OR (SELECT count(*) FROM product_assets WHERE product_id = p.id
           AND asset_type = 'Ảnh đại diện' AND storage_url LIKE '/uploads/urovo/%') <> 1;
    IF invalid_slugs IS NOT NULL THEN
        RAISE EXCEPTION 'Kiểm tra danh mục chính, nguồn, thông số và ảnh đại diện cho %', invalid_slugs;
    END IF;
    IF EXISTS (SELECT FROM product_spec_values
               WHERE btrim(raw_value) = '' OR source_id IS NULL
                  OR num_nonnulls(value_text, value_numeric, value_boolean, value_json) <> 1) THEN
        RAISE EXCEPTION 'Có thông số thiếu giá trị hoặc nguồn';
    END IF;
    IF EXISTS (
        SELECT FROM (
            SELECT storage_url AS url FROM product_assets
            WHERE asset_type IN ('Ảnh đại diện', 'Ảnh danh mục', 'Ảnh bìa', 'Tính năng', 'Ứng dụng', 'Phụ kiện')
            UNION ALL
            SELECT storage_image_url FROM product_accessories WHERE image_url IS NOT NULL
        ) photos
        WHERE url IS NULL OR url !~* '^/uploads/urovo/([a-z0-9_-]+/)+[a-z0-9_-]+[.](png|jpe?g|webp|gif|avif|svg)$'
    ) THEN
        RAISE EXCEPTION 'Có liên kết ảnh thiếu hoặc sai đường dẫn nội bộ';
    END IF;
    IF lower(unaccent('ĐIỆN thoại')) <> 'dien thoai' THEN
        RAISE EXCEPTION 'Không thể tìm kiếm tiếng Việt';
    END IF;
END $$;

SELECT (SELECT count(*) FROM products) AS products,
       (SELECT count(*) FROM categories) AS categories,
       (SELECT count(*) FROM spec_definitions) AS spec_types,
       (SELECT count(*) FROM product_spec_values) AS spec_values,
       (SELECT count(*) FROM product_assets WHERE storage_url LIKE '/uploads/urovo/%') AS images,
       (SELECT count(*) FROM product_accessories WHERE storage_image_url LIKE '/uploads/urovo/%') AS accessory_images;

