-- UROVO product catalog schema
-- Target: PostgreSQL 14+

BEGIN;

CREATE TABLE IF NOT EXISTS categories (
    id          BIGSERIAL PRIMARY KEY,
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    parent_id   BIGINT REFERENCES categories(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id                  BIGSERIAL PRIMARY KEY,
    model               TEXT NOT NULL,
    slug                TEXT NOT NULL UNIQUE,
    device_type         TEXT,
    label               TEXT,
    short_description   TEXT,
    official_url        TEXT,
    status              TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A product can belong to more than one catalog category (for example K388 Pro).
CREATE TABLE IF NOT EXISTS product_categories (
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (product_id, category_id)
);

CREATE TABLE IF NOT EXISTS sources (
    id          BIGSERIAL PRIMARY KEY,
    url         TEXT NOT NULL UNIQUE,
    source_type TEXT NOT NULL DEFAULT 'webpage',
    title       TEXT,
    fetched_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_sources (
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    source_id  BIGINT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    source_role TEXT NOT NULL DEFAULT 'product_page',
    PRIMARY KEY (product_id, source_id, source_role)
);

CREATE TABLE IF NOT EXISTS spec_definitions (
    id           BIGSERIAL PRIMARY KEY,
    code         TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    unit         TEXT,
    group_name   TEXT,
    value_type   TEXT NOT NULL DEFAULT 'text'
        CHECK (value_type IN ('text', 'numeric', 'boolean', 'json')),
    filterable   BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order   INTEGER NOT NULL DEFAULT 0
);

-- raw_value preserves the exact source text; typed columns make filtering possible.
CREATE TABLE IF NOT EXISTS product_spec_values (
    product_id    BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    spec_id       BIGINT NOT NULL REFERENCES spec_definitions(id) ON DELETE CASCADE,
    raw_value     TEXT NOT NULL,
    value_text    TEXT,
    value_numeric NUMERIC,
    value_boolean BOOLEAN,
    value_json    JSONB,
    source_id     BIGINT REFERENCES sources(id) ON DELETE SET NULL,
    PRIMARY KEY (product_id, spec_id),
    CHECK (num_nonnulls(value_text, value_numeric, value_boolean, value_json) <= 1)
);

CREATE TABLE IF NOT EXISTS product_assets (
    id          BIGSERIAL PRIMARY KEY,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    asset_type  TEXT NOT NULL,
    title       TEXT,
    description TEXT,
    source_url  TEXT NOT NULL,
    storage_url TEXT,
    source_id   BIGINT REFERENCES sources(id) ON DELETE SET NULL,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, source_url)
);

CREATE TABLE IF NOT EXISTS accessories (
    id           BIGSERIAL PRIMARY KEY,
    slug         TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_accessories (
    product_id    BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    accessory_id  BIGINT NOT NULL REFERENCES accessories(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL CHECK (relation_type IN ('included', 'optional', 'unknown')),
    image_url     TEXT,
    storage_image_url TEXT,
    source_id     BIGINT REFERENCES sources(id) ON DELETE SET NULL,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (product_id, accessory_id)
);

CREATE INDEX IF NOT EXISTS idx_products_model ON products (model);
CREATE INDEX IF NOT EXISTS idx_product_categories_category ON product_categories (category_id);
CREATE INDEX IF NOT EXISTS idx_product_specs_spec ON product_spec_values (spec_id);
CREATE INDEX IF NOT EXISTS idx_product_specs_numeric ON product_spec_values (spec_id, value_numeric);
CREATE INDEX IF NOT EXISTS idx_product_assets_type ON product_assets (product_id, asset_type);
CREATE INDEX IF NOT EXISTS idx_product_accessories_accessory ON product_accessories (accessory_id);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS categories_set_updated_at ON categories;
CREATE TRIGGER categories_set_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS products_set_updated_at ON products;
CREATE TRIGGER products_set_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS accessories_set_updated_at ON accessories;
CREATE TRIGGER accessories_set_updated_at
BEFORE UPDATE ON accessories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
