-- Run ONLY if expenses were rolled back after record-expenses-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261224140000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224140000';
