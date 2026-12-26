-- Single-grid preflight summary. READ ONLY. All rows must have ok = true before enable gate.
SELECT check_name, actual, expected, (actual = expected) AS ok
FROM (
SELECT 'stage1_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000')::text AS actual,
       'true' AS expected
UNION ALL SELECT 'stage2_recorded', exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text, 'true'
UNION ALL SELECT 'stage3_recorded', exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text, 'true'
UNION ALL SELECT 'stage3b_recorded', exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224120000')::text, 'true'
UNION ALL SELECT 'history_table_exists', (to_regclass('public.lease_rental_history') IS NOT NULL)::text, 'true'
UNION ALL SELECT 'persist_gate_exists', (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text, 'true'
UNION ALL SELECT 'runtime_singleton', (SELECT count(*)=1 FROM public.lease_persist_runtime WHERE singleton)::text, 'true'
UNION ALL SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'), 'false'
UNION ALL SELECT 'apply_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic')::text, 'true'
UNION ALL SELECT 'import_rpc_permissions', (SELECT count(*)=4 FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.proname IN
    ('apply_lease_import_atomic','correct_lease_import_atomic','activate_due_future_lease_atomic','cancel_future_lease_atomic')
    AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE'))::text, 'true'
UNION ALL SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
) s
ORDER BY check_name;