-- Run ONLY if stage 1 was rolled back after record-stage1-migration.sql was applied.
-- Removes metadata row only; does not change database objects.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261219130000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261219130000';