-- STAGE 3 VERIFY — atomic persist RPCs — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'history_rows', (SELECT count(*)::text FROM public.lease_rental_history), '0'
UNION ALL
SELECT 'apply_rpc_exec_auth', has_function_privilege('authenticated', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'apply_rpc_exec_anon', has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_rpc_exec_public', has_function_privilege('public', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'correct_rpc_exec_auth', has_function_privilege('authenticated', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'correct_rpc_exec_anon', has_function_privilege('anon', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'activate_rpc_exec_auth', has_function_privilege('authenticated', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'activate_rpc_exec_anon', has_function_privilege('anon', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_security_definer', (
  SELECT p.prosecdef::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_search_path_ok', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_checks_banned', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%admin_is_user_banned%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true';

SELECT p.proname,
       p.prosecdef AS security_definer,
       pg_get_userbyid(p.proowner) AS owner
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'apply_lease_import_atomic',
    'correct_lease_import_atomic',
    'activate_due_future_lease_atomic'
  )
ORDER BY p.proname;
