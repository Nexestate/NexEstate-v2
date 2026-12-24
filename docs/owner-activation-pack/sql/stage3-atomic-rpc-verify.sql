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
SELECT 'persist_gate_exists', (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
UNION ALL
SELECT 'apply_rpc_exec_auth', has_function_privilege('authenticated', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'apply_rpc_exec_anon', has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'correct_rpc_exec_auth', has_function_privilege('authenticated', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'correct_rpc_exec_anon', has_function_privilege('anon', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'correct_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'activate_rpc_exec_auth', has_function_privilege('authenticated', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'activate_rpc_exec_anon', has_function_privilege('anon', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'activate_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.activate_due_future_lease_atomic(uuid, boolean)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'apply_security_definer', (
  SELECT p.prosecdef::text FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'correct_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'cancel_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.cancel_future_lease_atomic(uuid, boolean, text)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'batch_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.activate_due_future_leases_batch(boolean)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'activate_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.activate_due_future_lease_atomic(uuid, boolean)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'apply_checks_banned', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%lease_persist_assert_actor%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_checks_persist_gate', (
  SELECT (
    (pg_get_functiondef(p.oid) LIKE '%lease_persist_assert_actor%')
    AND exists(
      SELECT 1 FROM pg_proc a JOIN pg_namespace n ON n.oid = a.pronamespace
      WHERE n.nspname = 'public' AND a.proname = 'lease_persist_assert_actor'
        AND pg_get_functiondef(a.oid) LIKE '%lease_persist_writes_enabled%'
        AND pg_get_functiondef(a.oid) LIKE '%admin_is_user_banned%'
    )
  )::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'correct_restores_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%payment_frequency%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
), 'true'
UNION ALL
SELECT 'cancel_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'cancel_future_lease_atomic'
)::text, 'true'
UNION ALL
SELECT 'batch_activate_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_leases_batch'
)::text, 'true'
UNION ALL
SELECT 'apply_does_not_invent_vat_18', (
  SELECT (pg_get_functiondef(p.oid) NOT LIKE '%coalesce(v_vat_rate, 18)%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_uses_server_snapshot', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%lease_import_business_snapshot%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_checks_payload_hash', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%idempotency key reused with a different payload%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'correct_blocks_later_operations', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%later business operations exist%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
), 'true';

SELECT p.proname,
       p.prosecdef AS security_definer,
       p.proconfig,
       pg_get_userbyid(p.proowner) AS owner
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'apply_lease_import_atomic',
    'correct_lease_import_atomic',
    'activate_due_future_lease_atomic',
    'cancel_future_lease_atomic',
    'activate_due_future_leases_batch',
    'lease_persist_writes_enabled'
  )
ORDER BY p.proname;
