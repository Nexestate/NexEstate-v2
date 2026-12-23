-- STAGE 2 VERIFY — lease_rental_history — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT 'history_rows' AS check_name,
       (SELECT count(*)::text FROM public.lease_rental_history) AS actual,
       '0' AS expected
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'select_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT')::text, 'true'
UNION ALL
SELECT 'insert_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT')::text, 'false'
UNION ALL
SELECT 'update_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE')::text, 'false'
UNION ALL
SELECT 'delete_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE')::text, 'false'
UNION ALL
SELECT 'rls_enabled', (
  SELECT c.relrowsecurity::text FROM pg_class c
  WHERE c.oid = 'public.lease_rental_history'::regclass
), 'true'
UNION ALL
SELECT 'trigger_exists', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_update'
)::text, 'true';

SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS qual, pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy
WHERE polrelid = 'public.lease_rental_history'::regclass
ORDER BY polname;

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'lease_rental_history'
ORDER BY indexname;
