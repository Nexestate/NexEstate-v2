-- Metadata only: align schema_migrations names with files (no DDL).
UPDATE supabase_migrations.schema_migrations
SET name = 'marketing_listings'
WHERE version = '20261207120000' AND name = 'lease_renewal_rpc_prep';

UPDATE supabase_migrations.schema_migrations
SET name = 'lease_renewal_rpc_prep'
WHERE version = '20261207120500';