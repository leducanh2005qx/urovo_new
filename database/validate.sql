-- Run after schema.sql and seed.sql.
-- This script is read-only except for raising an error when a core invariant fails.

DO $$
DECLARE
    product_count BIGINT;
    category_count BIGINT;
    spec_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO product_count FROM products;
    SELECT COUNT(*) INTO category_count FROM categories;
    SELECT COUNT(*) INTO spec_count FROM spec_definitions;

    IF product_count = 0 THEN
        RAISE EXCEPTION 'Validation failed: products is empty';
    END IF;
    IF category_count = 0 THEN
        RAISE EXCEPTION 'Validation failed: categories is empty';
    END IF;
    IF spec_count = 0 THEN
        RAISE EXCEPTION 'Validation failed: spec_definitions is empty';
    END IF;
END;
$$;

-- High-level counts for comparison with the source workbook.
SELECT 'products' AS table_name, COUNT(*) AS row_count FROM products
UNION ALL SELECT 'categories', COUNT(*) FROM categories
UNION ALL SELECT 'product_categories', COUNT(*) FROM product_categories
UNION ALL SELECT 'sources', COUNT(*) FROM sources
UNION ALL SELECT 'product_sources', COUNT(*) FROM product_sources
UNION ALL SELECT 'spec_definitions', COUNT(*) FROM spec_definitions
UNION ALL SELECT 'product_spec_values', COUNT(*) FROM product_spec_values
UNION ALL SELECT 'product_assets', COUNT(*) FROM product_assets
UNION ALL SELECT 'accessories', COUNT(*) FROM accessories
UNION ALL SELECT 'product_accessories', COUNT(*) FROM product_accessories
ORDER BY table_name;

-- These queries should return zero rows.
SELECT 'products_without_category' AS check_name, p.id, p.slug
FROM products p
LEFT JOIN product_categories pc ON pc.product_id = p.id
WHERE pc.product_id IS NULL;

SELECT 'products_without_source' AS check_name, p.id, p.slug
FROM products p
LEFT JOIN product_sources ps ON ps.product_id = p.id
WHERE ps.product_id IS NULL;

SELECT 'orphan_product_spec_values' AS check_name, psv.product_id, psv.spec_id
FROM product_spec_values psv
LEFT JOIN products p ON p.id = psv.product_id
LEFT JOIN spec_definitions sd ON sd.id = psv.spec_id
WHERE p.id IS NULL OR sd.id IS NULL;

SELECT 'empty_raw_spec_value' AS check_name, product_id, spec_id
FROM product_spec_values
WHERE NULLIF(BTRIM(raw_value), '') IS NULL;

SELECT 'duplicate_slugs' AS check_name, slug, COUNT(*)
FROM products
GROUP BY slug
HAVING COUNT(*) > 1;

-- Different categories naturally have different fields, so missing specs are review items.
SELECT p.model, sd.code AS missing_spec_code, sd.display_name
FROM products p
CROSS JOIN spec_definitions sd
LEFT JOIN product_spec_values psv
    ON psv.product_id = p.id AND psv.spec_id = sd.id
WHERE psv.product_id IS NULL
ORDER BY p.model, sd.sort_order;
