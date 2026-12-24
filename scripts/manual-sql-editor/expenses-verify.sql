-- EXPENSES VERIFY — READ ONLY
-- Stop if any expected value fails.

SELECT 'operating_expenses_exists' AS check_name,
       (to_regclass('public.operating_expenses') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'rls_enabled',
       (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.operating_expenses'::regclass),
       'true'
UNION ALL
SELECT 'select_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'SELECT')::text, 'true'
UNION ALL
SELECT 'insert_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'INSERT')::text, 'true'
UNION ALL
SELECT 'update_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'UPDATE')::text, 'true'
UNION ALL
SELECT 'delete_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'DELETE')::text, 'false'
UNION ALL
SELECT 'anon_select', has_table_privilege('anon', 'public.operating_expenses', 'SELECT')::text, 'false'
UNION ALL
SELECT 'delete_policy_absent',
       (NOT exists(
         SELECT 1 FROM pg_policy
         WHERE polrelid = 'public.operating_expenses'::regclass
           AND polname = 'operating_expenses_delete_own'
       ))::text,
       'true'
UNION ALL
SELECT 'expense_rows', (SELECT count(*)::text FROM public.operating_expenses), '0'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
