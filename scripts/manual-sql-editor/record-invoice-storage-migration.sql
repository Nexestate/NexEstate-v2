-- Run ONLY after invoice-storage-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261224150000', 'ai_invoice_imports_storage_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224150000';
