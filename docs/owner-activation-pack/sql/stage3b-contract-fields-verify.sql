-- STAGE 3b VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Stop if any expected value fails.

SELECT 'contract_fields_rpc_exists' AS check_name,
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       )::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'security_definer',
       (
         SELECT p.prosecdef::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'search_path_ok',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%')::text
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'authenticated_execute',
       has_function_privilege('authenticated', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')::text,
       'false'
UNION ALL
SELECT 'anon_execute',
       has_function_privilege('anon', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
