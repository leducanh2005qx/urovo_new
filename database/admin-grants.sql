-- Các vai trò đã được tạo bởi chủ cơ sở dữ liệu.
GRANT SELECT ON visible_products, image_translations TO urovo_reader;
GRANT USAGE ON SCHEMA public TO urovo_writer;
GRANT SELECT, INSERT, UPDATE ON products, sources, admin_users, customer_requests TO urovo_writer;
GRANT SELECT, INSERT, UPDATE, DELETE ON product_categories, product_sources,
    categories, spec_definitions, product_spec_values, product_assets, accessories,
    product_accessories, admin_sessions, image_translations TO urovo_writer;
GRANT SELECT ON visible_products TO urovo_writer;
GRANT USAGE ON SEQUENCE products_id_seq, categories_id_seq, sources_id_seq,
    spec_definitions_id_seq, product_assets_id_seq, accessories_id_seq TO urovo_writer;

