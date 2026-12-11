-- Read-only: migrations applied around marketing grants hotfix (ynpdtbgmbunntckqmcaf)
SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version >= '20261220100000'
ORDER BY version;

SELECT version
FROM supabase_migrations.schema_migrations
WHERE version = '20261222103000';