-- Run ONLY after Stage 1 Verify passed AND Storage UAT succeeded.
-- Records manual apply in migration history (metadata only — DDL already applied).
-- Target: ynpdtbgmbunntckqmcaf

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261219130000', 'storage_policy_helper_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261219130000';