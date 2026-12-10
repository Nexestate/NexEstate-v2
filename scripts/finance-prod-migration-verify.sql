-- Read-only: confirm only finance grants migration added on 2026-12-10 deploy window.
SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version >= '20261209233300'
ORDER BY version;