-- Run ONLY if stage 2 was rolled back after record-stage2-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261223160000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223160000';