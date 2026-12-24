-- STAGE 3b PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after Stage 3 verify passed. Stop if any expected value fails.

SELECT 'atomic_rpc_exists' AS check_name,
       (to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
UNION ALL
SELECT 'contract_fields_rpc_exists',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       )::text,
       'false'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'true'
UNION ALL
SELECT 'stage3b_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224120000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
