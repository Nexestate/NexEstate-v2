-- DRAFT ONLY — after 20261209233100. Renewal copy RPC + meter allocation helpers. Local dev only.
-- Migration id: 20261209233200 (replaces invalid timestamp 20261209241000).

DO $$ BEGIN
  CREATE TYPE finance_meter_allocation_method AS ENUM ('percent_manual', 'equal', 'by_area');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE property_meters
  ADD COLUMN IF NOT EXISTS default_allocation_method finance_meter_allocation_method NOT NULL DEFAULT 'percent_manual';

ALTER TABLE meter_readings
  ADD COLUMN IF NOT EXISTS allocation_method finance_meter_allocation_method;

-- Tolerate rounding on shared-meter splits (99.99–100.01)
CREATE OR REPLACE FUNCTION public.finance_charge_meter_reading(p_reading_id uuid)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r meter_readings%ROWTYPE;
  m property_meters%ROWTYPE;
  cat finance_charge_category;
  v_tariff numeric;
  v_amount numeric;
  v_ids uuid[] := '{}';
  v_charge_id uuid;
  alloc RECORD;
  v_total_share numeric := 0;
  v_tenant_id uuid;
  v_lease_id uuid;
  v_grand numeric;
  v_running numeric := 0;
  v_i int := 0;
  v_n int;
BEGIN
  SELECT * INTO r FROM meter_readings WHERE id = p_reading_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'finance_meter_reading_not_found' USING ERRCODE = 'P0001'; END IF;
  IF r.manager_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'finance_forbidden' USING ERRCODE = 'P0001'; END IF;
  IF r.status <> 'confirmed' THEN RAISE EXCEPTION 'finance_meter_reading_not_confirmed' USING ERRCODE = 'P0001'; END IF;
  IF r.status = 'charged' OR r.charge_id IS NOT NULL THEN RAISE EXCEPTION 'finance_meter_already_charged' USING ERRCODE = 'P0001'; END IF;

  SELECT * INTO m FROM property_meters WHERE id = r.meter_id;
  cat := CASE m.kind WHEN 'electricity' THEN 'electricity' WHEN 'water' THEN 'water' WHEN 'gas' THEN 'gas' END;

  v_tariff := coalesce(r.tariff_per_unit, meter_tariff_at(m.id, r.reading_date));
  v_amount := coalesce(r.amount, CASE WHEN v_tariff IS NOT NULL THEN round(r.consumption * v_tariff, 2) END);
  IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'finance_meter_amount_missing' USING ERRCODE = 'P0001'; END IF;

  IF m.is_shared THEN
    SELECT coalesce(sum(share_percent), 0) INTO v_total_share FROM meter_reading_allocations WHERE reading_id = r.id;
    IF abs(v_total_share - 100) > 0.02 THEN RAISE EXCEPTION 'finance_meter_allocations_incomplete' USING ERRCODE = 'P0001'; END IF;
    v_grand := coalesce(r.amount, round(r.consumption * coalesce(v_tariff, 0), 2));
    SELECT count(*) INTO v_n FROM meter_reading_allocations WHERE reading_id = r.id;
    FOR alloc IN SELECT * FROM meter_reading_allocations WHERE reading_id = r.id ORDER BY id LOOP
      v_i := v_i + 1;
      IF alloc.amount IS NOT NULL THEN
        v_amount := alloc.amount;
      ELSIF v_i = v_n THEN
        v_amount := round(v_grand - v_running, 2);
      ELSE
        v_amount := round(v_grand * (alloc.share_percent / 100.0), 2);
        v_running := v_running + v_amount;
      END IF;
      INSERT INTO billing_charges (
        manager_id, tenant_id, lease_id, property_id, unit_id, category, description, amount, frequency, due_date,
        vat_applicable, amount_basis, payee_type, status, metadata)
      VALUES (
        r.manager_id, alloc.tenant_id, alloc.lease_id, m.property_id, alloc.unit_id, cat,
        format('צריכת %s — %s', m.meter_number, r.reading_date::text),
        v_amount, 'one_time', r.reading_date, false, 'gross', 'landlord', 'open',
        jsonb_build_object('meter_reading_id', r.id, 'meter_id', m.id, 'source', 'meter'))
      RETURNING id INTO v_charge_id;
      UPDATE meter_reading_allocations SET charge_id = v_charge_id, amount = v_amount WHERE id = alloc.id;
      v_ids := array_append(v_ids, v_charge_id);
    END LOOP;
  ELSE
    IF m.unit_id IS NOT NULL THEN
      SELECT l.tenant_id, l.id INTO v_tenant_id, v_lease_id
      FROM leases l
      WHERE l.unit_id = m.unit_id AND l.is_active AND l.manager_id = r.manager_id
      ORDER BY l.start_date DESC LIMIT 1;
    END IF;
    IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'finance_meter_tenant_required' USING ERRCODE = 'P0001'; END IF;
    INSERT INTO billing_charges (
      manager_id, tenant_id, lease_id, property_id, unit_id, category, description, amount, frequency, due_date,
      vat_applicable, amount_basis, payee_type, status, metadata)
    VALUES (
      r.manager_id, v_tenant_id, v_lease_id, m.property_id, m.unit_id, cat,
      format('צריכת %s — %s', m.meter_number, r.reading_date::text),
      v_amount, 'one_time', r.reading_date, false, 'gross', 'landlord', 'open',
      jsonb_build_object('meter_reading_id', r.id, 'meter_id', m.id, 'source', 'meter'))
    RETURNING id INTO v_charge_id;
    v_ids := array_append(v_ids, v_charge_id);
  END IF;

  UPDATE meter_readings SET status = 'charged', charge_id = v_ids[1], amount = coalesce(r.amount, v_amount), tariff_per_unit = v_tariff WHERE id = r.id;
  RETURN v_ids;
END;
$$;

CREATE OR REPLACE FUNCTION public.finance_copy_renewal_terms(p_from_lease_id uuid, p_to_lease_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mgr uuid;
  v_tenant uuid;
BEGIN
  SELECT manager_id, tenant_id INTO v_mgr, v_tenant FROM leases WHERE id = p_to_lease_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'finance_lease_not_found' USING ERRCODE = 'P0001'; END IF;
  IF v_mgr IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'finance_forbidden' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM leases WHERE id = p_from_lease_id AND manager_id = v_mgr AND tenant_id = v_tenant) THEN
    RAISE EXCEPTION 'finance_lease_not_owned' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO lease_ancillary_subscriptions (manager_id, lease_id, catalog_item_id, custom_amount, billing_day, is_active)
  SELECT v_mgr, p_to_lease_id, catalog_item_id, custom_amount, billing_day, true
  FROM lease_ancillary_subscriptions
  WHERE lease_id = p_from_lease_id AND is_active
  ON CONFLICT (lease_id, catalog_item_id) DO NOTHING;

  INSERT INTO lease_charge_payment_prefs (manager_id, lease_id, category, instrument_id, method)
  SELECT v_mgr, p_to_lease_id, category, instrument_id, method
  FROM lease_charge_payment_prefs
  WHERE lease_id = p_from_lease_id
  ON CONFLICT (lease_id, category) DO NOTHING;

  INSERT INTO standing_orders (manager_id, tenant_id, lease_id, kind, amount, billing_day, instrument_id, notes, status)
  SELECT v_mgr, v_tenant, p_to_lease_id, kind, amount, billing_day, instrument_id, notes, 'documented'
  FROM standing_orders
  WHERE lease_id = p_from_lease_id AND status IN ('documented', 'paused');
END;
$$;

REVOKE ALL ON FUNCTION public.finance_copy_renewal_terms(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finance_copy_renewal_terms(uuid, uuid) TO authenticated;

DROP INDEX IF EXISTS billing_charges_meter_reading_idx;
CREATE UNIQUE INDEX IF NOT EXISTS billing_charges_meter_reading_tenant_idx
  ON billing_charges ((metadata->>'meter_reading_id'), tenant_id)
  WHERE metadata ? 'meter_reading_id' AND status <> 'void';

-- Refresh balance views after billing_charges.metadata (Postgres cannot OR REPLACE when c.* column order shifts)
DROP VIEW IF EXISTS public.finance_tenant_balances CASCADE;
DROP VIEW IF EXISTS public.finance_property_balances CASCADE;
DROP VIEW IF EXISTS public.finance_charge_balances CASCADE;

CREATE VIEW public.finance_charge_balances
WITH (security_invoker = true) AS
SELECT c.*,
       coalesce(p.paid, 0)::numeric(12, 2) AS paid_amount,
       (c.amount - coalesce(p.paid, 0))::numeric(12, 2) AS remaining_amount
FROM billing_charges c
LEFT JOIN LATERAL (
  SELECT sum(a.amount) AS paid FROM payment_allocations a
  JOIN payment_receipts r ON r.id = a.receipt_id AND r.status <> 'void'
  WHERE a.charge_id = c.id
) p ON true;

CREATE VIEW public.finance_tenant_balances
WITH (security_invoker = true) AS
SELECT t.id AS tenant_id, t.manager_id,
       coalesce(ch.charged_due, 0)::numeric(12, 2) AS charged_due,
       coalesce(ch.remaining_due, 0)::numeric(12, 2) AS debt_amount,
       coalesce(ch.remaining_future, 0)::numeric(12, 2) AS upcoming_amount,
       coalesce(rc.credit, 0)::numeric(12, 2) AS credit_amount,
       coalesce(rc.deposits, 0)::numeric(12, 2) AS deposits_held,
       coalesce(ch.open_count, 0) AS open_charges
FROM tenants t
LEFT JOIN LATERAL (
  SELECT sum(b.amount) FILTER (WHERE b.due_date <= current_date) AS charged_due,
         sum(b.remaining_amount) FILTER (WHERE b.due_date <= current_date) AS remaining_due,
         sum(b.remaining_amount) FILTER (WHERE b.due_date > current_date) AS remaining_future,
         count(*) FILTER (WHERE b.remaining_amount > 0) AS open_count
  FROM finance_charge_balances b
  WHERE b.tenant_id = t.id AND b.status NOT IN ('void', 'draft', 'written_off')
) ch ON true
LEFT JOIN LATERAL (
  SELECT sum(x.unallocated_amount) FILTER (WHERE x.receipt_type = 'payment') AS credit,
         sum(x.amount) FILTER (WHERE x.receipt_type = 'security_deposit' AND x.status <> 'void') AS deposits
  FROM finance_receipt_balances x WHERE x.tenant_id = t.id
) rc ON true;

CREATE VIEW public.finance_property_balances
WITH (security_invoker = true) AS
SELECT p.id AS property_id,
       coalesce(p.owner_id, p.broker_id) AS manager_id,
       coalesce(sum(b.remaining_amount) FILTER (WHERE b.due_date <= current_date), 0)::numeric(12, 2) AS debt_due,
       coalesce(sum(b.remaining_amount), 0)::numeric(12, 2) AS outstanding,
       count(b.id) FILTER (WHERE b.remaining_amount > 0) AS open_charges
FROM properties p
LEFT JOIN finance_charge_balances b
  ON b.property_id = p.id AND b.status NOT IN ('void', 'draft', 'written_off')
GROUP BY p.id, p.owner_id, p.broker_id;

GRANT SELECT ON public.finance_charge_balances, public.finance_tenant_balances, public.finance_property_balances TO authenticated;