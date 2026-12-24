-- STAGE 2 PREFLIGHT — lease_rental_history — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261219130000', '20261223160000', '20261223170000', '20261224120000')
ORDER BY version;

SELECT 'stage1_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'history_table_exists',
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text,
       'false'
UNION ALL
SELECT 'is_admin_exists',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'is_admin'
       )::text,
       'true'
UNION ALL
SELECT 'is_admin_security_definer',
       coalesce((
         SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'is_admin'
       ), false)::text,
       'true'
UNION ALL
SELECT 'leases_admin_policy_exists',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'Admins full access leases')::text,
       'true'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'stage2_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text,
       'false';
