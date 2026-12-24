-- Rollback metadata only — does not drop the function.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';

COMMIT;

SELECT count(*)::text AS stage3b_recorded
FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';