-- STAGE 3 VERIFY — atomic persist RPCs — READ ONLY

SELECT json_build_object(
  'leases', (SELECT count(*) FROM public.leases),
  'tenants', (SELECT count(*) FROM public.tenants),
  'units', (SELECT count(*) FROM public.property_units),
  'history_rows', (SELECT count(*) FROM public.lease_rental_history),
  'apply_rpc_exec_auth', has_function_privilege('authenticated', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE'),
  'apply_rpc_exec_anon', has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE'),
  'apply_rpc_exec_public', has_function_privilege('public', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE'),
  'correct_rpc_exec_auth', has_function_privilege('authenticated', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE'),
  'activate_rpc_exec_auth', has_function_privilege('authenticated', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE'),
  'apply_security_definer', (
    SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
  ),
  'apply_search_path_ok', (
    SELECT pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%'
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
  )
) AS verify;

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

-- Expected: EXECUTE for authenticated only; anon/public false; security_definer true