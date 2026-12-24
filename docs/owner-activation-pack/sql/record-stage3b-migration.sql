-- Run ONLY after stage3b-contract-fields-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261224120000', 'lease_import_contract_fields_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';