-- Run ONLY after stage3-atomic-rpc-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261223170000', 'lease_import_atomic_rpc_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';