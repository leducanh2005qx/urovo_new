-- Chạy được trên cả cơ sở dữ liệu đã nạp danh mục.
BEGIN;

ALTER TABLE products ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE OR REPLACE VIEW visible_products AS
    SELECT id, slug, model, label, device_type, short_description
    FROM products WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS admin_users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username text NOT NULL UNIQUE CHECK (username = lower(username)),
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin','editor','sales')),
    enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash bytea PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_sessions_user ON admin_sessions(user_id);
CREATE INDEX IF NOT EXISTS ix_sessions_expiry ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS image_translations (
    image_key text PRIMARY KEY CHECK (image_key ~ '^[0-9a-f]{12}$'),
    translation jsonb NOT NULL CHECK (jsonb_typeof(translation) = 'object'),
    updated_by bigint REFERENCES admin_users(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_requests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('consultation','quote')),
    product_id bigint REFERENCES products(id) ON DELETE SET NULL,
    product_model text,
    quantity integer CHECK (quantity BETWEEN 1 AND 1000000),
    customer_name text NOT NULL,
    phone text,
    email text,
    message text,
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','completed','cancelled')),
    staff_note text,
    updated_by bigint REFERENCES admin_users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (phone IS NOT NULL OR email IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_requests_status_id ON customer_requests(status, id DESC);
COMMIT;

