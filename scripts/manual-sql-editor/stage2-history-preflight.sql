-- STAGE 2 PREFLIGHT — lease_rental_history — READ ONLY
-- Requires Stage 1 completed only if you need Storage for documents; table itself has no Storage dependency.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261223160000', '20261223170000')
ORDER BY version;

SELECT json_build_object(
  'history_table_exists', to_regclass('public.lease_rental_history') IS NOT NULL,
  'is_admin_exists', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_admin'
  ),
  'is_admin_security_definer', (
    SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_admin'
  ),
  'leases_admin_policy_exists', exists(
    SELECT 1 FROM pg_policy WHERE polname = 'Admins full access leases'
  ),
  'leases', (SELECT count(*) FROM public.leases),
  'tenants', (SELECT count(*) FROM public.tenants),
  'units', (SELECT count(*) FROM public.property_units)
) AS preflight;

-- Expected: history_table_exists = false; version 20261223160000 not in schema_migrations