-- STAGE 3b PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after Stage 3 verify passed. Stop if function already exists unless you intend to replace it.

SELECT to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NOT NULL AS atomic_rpc_exists;

SELECT EXISTS (
  SELECT 1 FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
) AS contract_fields_rpc_exists;

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';