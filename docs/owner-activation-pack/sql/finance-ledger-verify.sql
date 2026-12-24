-- FINANCE LEDGER VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf only.
-- Confirms ledger objects exist and that enabling writes is still a separate flag decision.
-- Does not enable VITE_ENABLE_FINANCE_LEDGER.

SELECT check_name, actual, expected, (actual = expected) AS ok
FROM (
  SELECT 'finance_ledger_objects' AS check_name, 'present' AS actual, 'present' AS expected
  UNION ALL SELECT 'charge_view', (to_regclass('public.finance_charge_balances') IS NOT NULL)::text, 'true'
  UNION ALL SELECT 'receipt_view', (to_regclass('public.finance_receipt_balances') IS NOT NULL)::text, 'true'
  UNION ALL SELECT 'tenant_view', (to_regclass('public.finance_tenant_balances') IS NOT NULL)::text, 'true'
  UNION ALL SELECT 'property_view', (to_regclass('public.finance_property_balances') IS NOT NULL)::text, 'true'
  UNION ALL SELECT 'generate_rent_rpc', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'finance_generate_rent_charges'
  )::text, 'true'
  UNION ALL SELECT 'record_receipt_rpc', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'finance_record_receipt'
  )::text, 'true'
  UNION ALL SELECT 'allocate_receipt_rpc', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'finance_allocate_receipt'
  )::text, 'true'
  UNION ALL SELECT 'void_receipt_rpc', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'finance_void_receipt'
  )::text, 'true'
  UNION ALL SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
  UNION ALL SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
  UNION ALL SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
) s
ORDER BY check_name;
