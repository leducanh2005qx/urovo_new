-- Apply this only to a database created from the earlier schema.sql.
-- New installations should use the current database/schema.sql instead.

BEGIN;

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS official_url TEXT;

UPDATE products p
SET official_url = s.url
FROM product_sources ps
JOIN sources s ON s.id = ps.source_id
WHERE ps.product_id = p.id
  AND ps.source_role = 'product_page'
  AND p.official_url IS NULL;

ALTER TABLE product_assets
    RENAME COLUMN url TO source_url;

ALTER TABLE product_assets
    ADD COLUMN IF NOT EXISTS storage_url TEXT;

ALTER TABLE product_accessories
    ADD COLUMN IF NOT EXISTS storage_image_url TEXT;

ALTER TABLE product_assets
    DROP CONSTRAINT IF EXISTS product_assets_product_id_url_key;

ALTER TABLE product_assets
    ADD CONSTRAINT product_assets_product_id_source_url_key UNIQUE (product_id, source_url);

COMMIT;
