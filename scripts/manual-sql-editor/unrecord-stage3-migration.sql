-- Run ONLY if stage 3 was rolled back after record-stage3-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';