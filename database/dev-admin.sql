\set ON_ERROR_STOP on
\i /catalog/migrations/002_admin.sql
\i /catalog/migrations/003_webp.sql
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'urovo_writer') THEN
        EXECUTE format('CREATE ROLE urovo_writer LOGIN PASSWORD %L',
            btrim(pg_read_file('/run/secrets/pg-writer')));
    END IF;
END $$;
\i /catalog/admin-grants.sql

