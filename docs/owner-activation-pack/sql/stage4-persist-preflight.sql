-- STAGE 4 PREFLIGHT — persist dependencies — READ ONLY
-- Do not enable VITE_ENABLE_AI_LEASE_PERSIST unless every expected value matches.
-- persist_writes_enabled must stay false until a separate owner approval enables the server gate.
-- Export each result grid to CSV.

SELECT 'stage1_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'stage2_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text,
       'true'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'true'
UNION ALL
SELECT 'helper_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
)::text, 'true'
UNION ALL
SELECT 'history_table_exists', (to_regclass('public.lease_rental_history') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'runtime_singleton', (SELECT count(*)=1 FROM public.lease_persist_runtime WHERE singleton)::text, 'true'
UNION ALL
SELECT 'batch_activation_guard', exists(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.activate_due_future_leases_batch(boolean)')
    AND p.prosecdef AND p.prosrc LIKE '%lease_persist_assert_actor()%'
    AND p.prosrc LIKE '%future_lease%' AND p.prosrc LIKE '%terminated_date IS NULL%'
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
)::text, 'true'
UNION ALL
SELECT 'persist_actor_gate', exists(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.lease_persist_assert_actor()')
    AND p.prosrc LIKE '%writes_enabled%'
)::text, 'true'
UNION ALL
SELECT 'import_rpc_permissions', (SELECT count(*)=4 FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.proname IN
    ('apply_lease_import_atomic','correct_lease_import_atomic','activate_due_future_lease_atomic','cancel_future_lease_atomic')
    AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE'))::text, 'true'
UNION ALL
SELECT 'apply_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
)::text, 'true'
UNION ALL
SELECT 'correct_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'correct_lease_import_atomic'
)::text, 'true'
UNION ALL
SELECT 'activate_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_lease_atomic'
)::text, 'true'
UNION ALL
SELECT 'cancel_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'cancel_future_lease_atomic'
)::text, 'true'
UNION ALL
SELECT 'stage3b_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224120000')::text,
       'true'
UNION ALL
SELECT 'contract_fields_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
)::text, 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'persist_gate_exists', (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
UNION ALL
SELECT 'profile_select_authenticated', has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT')::text, 'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261219130000', '20261223160000', '20261223170000', '20261224120000')
ORDER BY version;
