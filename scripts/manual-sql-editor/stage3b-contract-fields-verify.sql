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
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ), false)::text,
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
SELECT 'public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.apply_lease_contract_fields(uuid,jsonb)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'checks_persist_gate',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%lease_persist_writes_enabled%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'uses_property_edit_access',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%has_property_share%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'approved_overwrite_supported',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%fields_approved%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
