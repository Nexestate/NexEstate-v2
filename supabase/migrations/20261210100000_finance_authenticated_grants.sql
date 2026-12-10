-- P0 prod hotfix: finance ledger tables were created with RLS but without table-level GRANTs
-- for the authenticated role. security_invoker balance views require SELECT on underlying tables.
-- Target: NexEstate production ynpdtbgmbunntckqmcaf only (apply via staged deploy).

-- Ledger tables (RLS enforces manager scope)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_charges TO authenticated;
GRANT SELECT ON public.payment_receipts TO authenticated;
GRANT SELECT ON public.payment_allocations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.standing_orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_instruments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.charge_catalog_items TO authenticated;
GRANT SELECT ON public.financial_audit_log TO authenticated;

-- Meters & ancillary (Phase C/D)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_meters TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meter_readings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meter_tariffs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meter_reading_allocations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lease_ancillary_subscriptions TO authenticated;

-- Balance views (idempotent; 20261209233200 omitted finance_receipt_balances)
GRANT SELECT ON public.finance_charge_balances, public.finance_receipt_balances,
  public.finance_tenant_balances, public.finance_property_balances TO authenticated;

-- Legacy lease payments read (PostgREST; RLS policies already on table)
GRANT SELECT ON public.lease_payments TO authenticated;