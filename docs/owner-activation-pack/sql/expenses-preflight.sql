-- EXPENSES PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Independent of lease persist. Stop if any expected value fails.

SELECT 'operating_expenses_exists' AS check_name,
       (to_regclass('public.operating_expenses') IS NOT NULL)::text AS actual,
       'false' AS expected
UNION ALL
SELECT 'vendors_exist', (to_regclass('public.vendors') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'service_requests_exist', (to_regclass('public.service_requests') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'can_edit_property_ops_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'can_edit_property_ops'
)::text, 'true'
UNION ALL
SELECT 'can_read_property_ops_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'can_read_property_ops'
)::text, 'true'
UNION ALL
SELECT 'expenses_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224140000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
