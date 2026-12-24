-- FINANCE LEDGER PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf only. Production URL: https://www.nexestate.co
-- Does not enable VITE_ENABLE_FINANCE_LEDGER. Does not write charges, receipts, or expenses.
-- Missing ledger activity must not be treated as a zero balance.

SELECT 'finance_charge_balances' AS check_name,
       (to_regclass('public.finance_charge_balances') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'finance_receipt_balances',
       (to_regclass('public.finance_receipt_balances') IS NOT NULL)::text,
       'true'
UNION ALL
SELECT 'finance_tenant_balances',
       (to_regclass('public.finance_tenant_balances') IS NOT NULL)::text,
       'true'
UNION ALL
SELECT 'finance_property_balances',
       (to_regclass('public.finance_property_balances') IS NOT NULL)::text,
       'true'
UNION ALL
SELECT 'finance_generate_rent_charges',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'finance_generate_rent_charges'
       )::text,
       'true'
UNION ALL
SELECT 'finance_record_receipt',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'finance_record_receipt'
       )::text,
       'true'
UNION ALL
SELECT 'billing_charges', (SELECT count(*)::text FROM public.billing_charges), '0'
UNION ALL
SELECT 'payment_receipts', (SELECT count(*)::text FROM public.payment_receipts), '0'
UNION ALL
SELECT 'lease_payments', (SELECT count(*)::text FROM public.lease_payments), '0'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
