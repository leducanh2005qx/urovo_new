-- Docker chỉ chạy tệp này khi khởi tạo ổ dữ liệu trống.
\set ON_ERROR_STOP on
\i /catalog/schema.sql
\i /catalog/seed.sql
\i /catalog/local_images.sql
\i /catalog/api.sql

DO $$
BEGIN
    EXECUTE format('CREATE ROLE urovo_reader LOGIN PASSWORD %L',
                   btrim(pg_read_file('/run/secrets/pg-reader')));
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO urovo_reader;
GRANT SELECT ON categories, products, product_categories, spec_definitions,
    product_spec_values, product_assets, accessories, product_accessories TO urovo_reader;
ALTER ROLE urovo_reader SET default_transaction_read_only = on;
\i /catalog/dev-admin.sql

