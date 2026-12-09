-- DRAFT ONLY — Finance Phase B services (local dev). Applies after 20261209160000_finance_phase_b_core.sql.
-- Target prod ynpdtbgmbunntckqmcaf requires explicit owner approval. Additive; no change to lease_payments / leases.monthly_rent.
-- Manual ledger only: no provider, no clearing, no accounting documents.

-- ---------------------------------------------------------------- columns
ALTER TABLE payment_receipts
  ADD COLUMN IF NOT EXISTS receipt_type text NOT NULL DEFAULT 'payment'
    CHECK (receipt_type IN ('payment', 'security_deposit', 'direct_to_vendor')),
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS void_reason text;

CREATE UNIQUE INDEX IF NOT EXISTS payment_receipts_idem_idx
  ON payment_receipts (manager_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE billing_charges
  ADD COLUMN IF NOT EXISTS payee_type text NOT NULL DEFAULT 'landlord'
    CHECK (payee_type IN ('landlord', 'management', 'vendor', 'authority'));

CREATE UNIQUE INDEX IF NOT EXISTS billing_charges_rent_period_idx
  ON billing_charges (lease_id, period_start) WHERE category = 'rent' AND status <> 'void';

ALTER TABLE billing_charges DROP CONSTRAINT IF EXISTS billing_charges_amount_positive;
ALTER TABLE billing_charges ADD CONSTRAINT billing_charges_amount_positive CHECK (amount > 0);
ALTER TABLE payment_receipts DROP CONSTRAINT IF EXISTS payment_receipts_amount_positive;
ALTER TABLE payment_receipts ADD CONSTRAINT payment_receipts_amount_positive CHECK (amount > 0);
ALTER TABLE checks DROP CONSTRAINT IF EXISTS checks_amount_positive;
ALTER TABLE checks ADD CONSTRAINT checks_amount_positive CHECK (amount > 0);

-- ---------------------------------------------------------------- reference guard
-- Every tenant / lease / property / unit referenced by a finance row must belong to the same manager.
CREATE OR REPLACE FUNCTION public.finance_assert_refs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j jsonb := to_jsonb(NEW);
  v_mgr uuid := (j ->> 'manager_id')::uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND v_mgr IS DISTINCT FROM (to_jsonb(OLD) ->> 'manager_id')::uuid THEN
    RAISE EXCEPTION 'finance_manager_immutable' USING ERRCODE = 'P0001';
  END IF;
  IF j ? 'tenant_id' AND j ->> 'tenant_id' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = (j ->> 'tenant_id')::uuid AND t.manager_id = v_mgr) THEN
    RAISE EXCEPTION 'finance_tenant_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF j ? 'lease_id' AND j ->> 'lease_id' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.id = (j ->> 'lease_id')::uuid AND l.manager_id = v_mgr) THEN
    RAISE EXCEPTION 'finance_lease_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF j ? 'property_id' AND j ->> 'property_id' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM properties p WHERE p.id = (j ->> 'property_id')::uuid
                     AND (p.owner_id = v_mgr OR p.broker_id = v_mgr)) THEN
    RAISE EXCEPTION 'finance_property_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF j ? 'unit_id' AND j ->> 'unit_id' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM property_units u JOIN properties p ON p.id = u.property_id
                     WHERE u.id = (j ->> 'unit_id')::uuid AND (p.owner_id = v_mgr OR p.broker_id = v_mgr)) THEN
    RAISE EXCEPTION 'finance_unit_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF j ? 'instrument_id' AND j ->> 'instrument_id' IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM payment_instruments i WHERE i.id = (j ->> 'instrument_id')::uuid AND i.manager_id = v_mgr) THEN
    RAISE EXCEPTION 'finance_instrument_not_owned' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['charge_catalog_items', 'payment_instruments', 'checks', 'standing_orders', 'billing_charges', 'payment_receipts']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS finance_assert_refs ON %I', t);
    EXECUTE format('CREATE TRIGGER finance_assert_refs BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.finance_assert_refs()', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------- RLS (complete the core draft)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['charge_catalog_items', 'payment_instruments', 'checks', 'standing_orders']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS finance_manager_rw ON %I', t);
    EXECUTE format('CREATE POLICY finance_manager_rw ON %I FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin()) WITH CHECK (manager_id = auth.uid())', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS finance_audit_read ON financial_audit_log;
CREATE POLICY finance_audit_read ON financial_audit_log FOR SELECT TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin());
REVOKE INSERT, UPDATE, DELETE ON financial_audit_log FROM anon, authenticated;

-- Allocations and receipts change balances: writes only through the RPCs below.
DROP POLICY IF EXISTS finance_manager_rw ON payment_allocations;
DROP POLICY IF EXISTS finance_allocations_read ON payment_allocations;
CREATE POLICY finance_allocations_read ON payment_allocations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM payment_receipts r WHERE r.id = receipt_id AND (r.manager_id = auth.uid() OR public.is_admin())));
REVOKE INSERT, UPDATE, DELETE ON payment_allocations FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON payment_receipts FROM anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['charge_catalog_items', 'payment_instruments', 'checks', 'standing_orders', 'billing_charges', 'payment_receipts', 'payment_allocations', 'financial_audit_log']
  LOOP
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
  END LOOP;
END $$;

-- Charge amount / status are managed by the ledger once money is allocated.
CREATE OR REPLACE FUNCTION public.finance_guard_charge_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_paid numeric;
BEGIN
  SELECT coalesce(sum(a.amount), 0) INTO v_paid FROM payment_allocations a
  JOIN payment_receipts r ON r.id = a.receipt_id AND r.status <> 'void'
  WHERE a.charge_id = NEW.id;
  IF v_paid > 0 AND (NEW.amount < v_paid OR NEW.status IN ('void', 'draft')) THEN
    RAISE EXCEPTION 'finance_charge_has_allocations' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_guard_charge_update ON billing_charges;
CREATE TRIGGER finance_guard_charge_update BEFORE UPDATE ON billing_charges
  FOR EACH ROW EXECUTE FUNCTION public.finance_guard_charge_update();

CREATE OR REPLACE FUNCTION public.finance_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r jsonb := to_jsonb(coalesce(NEW, OLD));
BEGIN
  INSERT INTO financial_audit_log (manager_id, entity_type, entity_id, action, payload, created_by)
  VALUES ((r ->> 'manager_id')::uuid, TG_TABLE_NAME, (r ->> 'id')::uuid, lower(TG_OP),
          CASE WHEN TG_OP = 'UPDATE' THEN jsonb_build_object('before', to_jsonb(OLD), 'after', to_jsonb(NEW)) ELSE r END,
          auth.uid());
  RETURN coalesce(NEW, OLD);
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['billing_charges', 'payment_receipts', 'checks', 'standing_orders', 'payment_instruments']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS finance_audit ON %I', t);
    EXECUTE format('CREATE TRIGGER finance_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION public.finance_audit()', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------- balances
CREATE OR REPLACE FUNCTION public.finance_refresh_charge_status(p_charge_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE billing_charges c SET status = CASE
      WHEN paid.total >= c.amount THEN 'paid'::finance_charge_status
      WHEN paid.total > 0 THEN 'partially_paid'::finance_charge_status
      ELSE 'open'::finance_charge_status END
  FROM (SELECT coalesce(sum(a.amount), 0) AS total FROM payment_allocations a
        JOIN payment_receipts r ON r.id = a.receipt_id AND r.status <> 'void'
        WHERE a.charge_id = p_charge_id) paid
  WHERE c.id = p_charge_id AND c.status NOT IN ('void', 'written_off', 'draft');
$$;

REVOKE ALL ON FUNCTION public.finance_refresh_charge_status(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE VIEW public.finance_charge_balances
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

CREATE OR REPLACE VIEW public.finance_receipt_balances
WITH (security_invoker = true) AS
SELECT r.*,
       coalesce(a.allocated, 0)::numeric(12, 2) AS allocated_amount,
       CASE WHEN r.status = 'void' THEN 0 ELSE (r.amount - coalesce(a.allocated, 0)) END::numeric(12, 2) AS unallocated_amount
FROM payment_receipts r
LEFT JOIN LATERAL (SELECT sum(x.amount) AS allocated FROM payment_allocations x WHERE x.receipt_id = r.id) a ON true;

-- Debt = remaining on non-void charges already due. Credit = unallocated payments (deposits / vendor payments excluded).
CREATE OR REPLACE VIEW public.finance_tenant_balances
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

GRANT SELECT ON public.finance_charge_balances, public.finance_receipt_balances, public.finance_tenant_balances TO authenticated;
REVOKE ALL ON public.finance_charge_balances, public.finance_receipt_balances, public.finance_tenant_balances FROM anon;

-- ---------------------------------------------------------------- RPCs
-- Records an actual receipt and allocates it to charges atomically. Same idempotency key → same receipt id.
CREATE OR REPLACE FUNCTION public.finance_record_receipt(
  p_idempotency_key text,
  p_tenant_id uuid,
  p_lease_id uuid,
  p_method finance_payment_method_kind,
  p_amount numeric,
  p_received_at timestamptz,
  p_reference text,
  p_notes text,
  p_receipt_type text DEFAULT 'payment',
  p_allocations jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing uuid;
  v_receipt uuid;
  v_alloc jsonb;
  v_charge billing_charges%ROWTYPE;
  v_remaining numeric;
  v_amt numeric;
  v_total numeric := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'finance_idempotency_required' USING ERRCODE = 'P0001';
  END IF;
  SELECT id INTO v_existing FROM payment_receipts WHERE manager_id = v_uid AND idempotency_key = p_idempotency_key;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'finance_invalid_amount' USING ERRCODE = 'P0001';
  END IF;
  IF p_receipt_type <> 'payment' AND jsonb_array_length(coalesce(p_allocations, '[]')) > 0 THEN
    RAISE EXCEPTION 'finance_only_payments_allocate' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO payment_receipts (manager_id, tenant_id, lease_id, method, amount, received_at, reference, notes, receipt_type, idempotency_key)
  VALUES (v_uid, p_tenant_id, p_lease_id, p_method, round(p_amount, 2), coalesce(p_received_at, now()),
          nullif(trim(p_reference), ''), nullif(trim(p_notes), ''), p_receipt_type, p_idempotency_key)
  RETURNING id INTO v_receipt;

  FOR v_alloc IN SELECT * FROM jsonb_array_elements(coalesce(p_allocations, '[]'))
  LOOP
    v_amt := round((v_alloc ->> 'amount')::numeric, 2);
    IF v_amt IS NULL OR v_amt <= 0 THEN
      RAISE EXCEPTION 'finance_invalid_allocation' USING ERRCODE = 'P0001';
    END IF;
    SELECT * INTO v_charge FROM billing_charges WHERE id = (v_alloc ->> 'charge_id')::uuid FOR UPDATE;
    IF NOT FOUND OR v_charge.manager_id <> v_uid THEN
      RAISE EXCEPTION 'finance_charge_not_owned' USING ERRCODE = 'P0001';
    END IF;
    IF v_charge.status IN ('void', 'draft', 'written_off') THEN
      RAISE EXCEPTION 'finance_charge_not_payable' USING ERRCODE = 'P0001';
    END IF;
    IF p_tenant_id IS NOT NULL AND v_charge.tenant_id IS DISTINCT FROM p_tenant_id THEN
      RAISE EXCEPTION 'finance_charge_other_tenant' USING ERRCODE = 'P0001';
    END IF;
    SELECT v_charge.amount - coalesce(sum(a.amount), 0) INTO v_remaining
    FROM payment_allocations a JOIN payment_receipts r ON r.id = a.receipt_id AND r.status <> 'void'
    WHERE a.charge_id = v_charge.id;
    IF v_amt > v_remaining THEN
      RAISE EXCEPTION 'finance_over_allocation' USING ERRCODE = 'P0001';
    END IF;
    v_total := v_total + v_amt;
    IF v_total > round(p_amount, 2) THEN
      RAISE EXCEPTION 'finance_allocation_exceeds_receipt' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO payment_allocations (receipt_id, charge_id, amount, created_by) VALUES (v_receipt, v_charge.id, v_amt, v_uid);
    PERFORM public.finance_refresh_charge_status(v_charge.id);
  END LOOP;

  IF v_total > 0 THEN
    UPDATE payment_receipts SET status = 'allocated' WHERE id = v_receipt;
  END IF;
  RETURN v_receipt;
END;
$$;

-- Allocates the unallocated part of an existing receipt (e.g. a credit) to open charges.
CREATE OR REPLACE FUNCTION public.finance_allocate_receipt(p_receipt_id uuid, p_allocations jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  r payment_receipts%ROWTYPE;
  v_alloc jsonb;
  v_charge billing_charges%ROWTYPE;
  v_left numeric;
  v_remaining numeric;
  v_amt numeric;
BEGIN
  SELECT * INTO r FROM payment_receipts WHERE id = p_receipt_id FOR UPDATE;
  IF NOT FOUND OR r.manager_id <> v_uid THEN
    RAISE EXCEPTION 'finance_receipt_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF r.status = 'void' OR r.receipt_type <> 'payment' THEN
    RAISE EXCEPTION 'finance_receipt_not_allocatable' USING ERRCODE = 'P0001';
  END IF;
  SELECT r.amount - coalesce(sum(amount), 0) INTO v_left FROM payment_allocations WHERE receipt_id = r.id;
  FOR v_alloc IN SELECT * FROM jsonb_array_elements(coalesce(p_allocations, '[]'))
  LOOP
    v_amt := round((v_alloc ->> 'amount')::numeric, 2);
    SELECT * INTO v_charge FROM billing_charges WHERE id = (v_alloc ->> 'charge_id')::uuid FOR UPDATE;
    IF NOT FOUND OR v_charge.manager_id <> v_uid THEN
      RAISE EXCEPTION 'finance_charge_not_owned' USING ERRCODE = 'P0001';
    END IF;
    IF v_charge.status IN ('void', 'draft', 'written_off') THEN
      RAISE EXCEPTION 'finance_charge_not_payable' USING ERRCODE = 'P0001';
    END IF;
    IF r.tenant_id IS NOT NULL AND v_charge.tenant_id IS DISTINCT FROM r.tenant_id THEN
      RAISE EXCEPTION 'finance_charge_other_tenant' USING ERRCODE = 'P0001';
    END IF;
    SELECT v_charge.amount - coalesce(sum(a.amount), 0) INTO v_remaining
    FROM payment_allocations a JOIN payment_receipts x ON x.id = a.receipt_id AND x.status <> 'void'
    WHERE a.charge_id = v_charge.id;
    IF v_amt IS NULL OR v_amt <= 0 OR v_amt > v_remaining THEN
      RAISE EXCEPTION 'finance_over_allocation' USING ERRCODE = 'P0001';
    END IF;
    IF v_amt > v_left THEN
      RAISE EXCEPTION 'finance_allocation_exceeds_receipt' USING ERRCODE = 'P0001';
    END IF;
    v_left := v_left - v_amt;
    INSERT INTO payment_allocations (receipt_id, charge_id, amount, created_by) VALUES (r.id, v_charge.id, v_amt, v_uid);
    PERFORM public.finance_refresh_charge_status(v_charge.id);
  END LOOP;
  UPDATE payment_receipts SET status = 'allocated' WHERE id = r.id AND EXISTS (SELECT 1 FROM payment_allocations WHERE receipt_id = r.id);
END;
$$;

-- Voids a receipt (history kept in audit log); its allocations stop counting and charges reopen.
CREATE OR REPLACE FUNCTION public.finance_void_receipt(p_receipt_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r payment_receipts%ROWTYPE;
  v_charge uuid;
BEGIN
  SELECT * INTO r FROM payment_receipts WHERE id = p_receipt_id FOR UPDATE;
  IF NOT FOUND OR r.manager_id <> auth.uid() THEN
    RAISE EXCEPTION 'finance_receipt_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF r.status = 'void' THEN
    RETURN;
  END IF;
  IF coalesce(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'finance_void_reason_required' USING ERRCODE = 'P0001';
  END IF;
  UPDATE payment_receipts SET status = 'void', void_reason = trim(p_reason), updated_at = now() WHERE id = r.id;
  FOR v_charge IN SELECT DISTINCT charge_id FROM payment_allocations WHERE receipt_id = r.id
  LOOP
    PERFORM public.finance_refresh_charge_status(v_charge);
  END LOOP;
END;
$$;

-- Generates monthly rent charges for a lease period (idempotent per month). Does not touch lease data.
-- billing_charges.amount is always the payable total. leases has no "rent includes VAT" flag, so for VAT leases
-- the caller must state it explicitly (p_rent_includes_vat) — the ledger never guesses.
DROP FUNCTION IF EXISTS public.finance_generate_rent_charges(uuid, date, date);
CREATE OR REPLACE FUNCTION public.finance_generate_rent_charges(
  p_lease_id uuid,
  p_from date,
  p_to date,
  p_rent_includes_vat boolean DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  l leases%ROWTYPE;
  v_month date;
  v_due date;
  v_amount numeric;
  v_basis text := 'net';
  n integer := 0;
BEGIN
  SELECT * INTO l FROM leases WHERE id = p_lease_id;
  IF NOT FOUND OR NOT (l.manager_id = auth.uid()) THEN
    RAISE EXCEPTION 'finance_lease_not_owned' USING ERRCODE = 'P0001';
  END IF;
  IF p_to < p_from OR p_to > p_from + interval '36 months' THEN
    RAISE EXCEPTION 'finance_invalid_period' USING ERRCODE = 'P0001';
  END IF;
  IF l.monthly_rent IS NULL OR l.monthly_rent <= 0 THEN
    RAISE EXCEPTION 'finance_lease_without_rent' USING ERRCODE = 'P0001';
  END IF;
  v_amount := l.monthly_rent;
  IF coalesce(l.include_vat, false) THEN
    IF l.vat_rate IS NULL OR p_rent_includes_vat IS NULL THEN
      RAISE EXCEPTION 'finance_rent_vat_basis_required' USING ERRCODE = 'P0001';
    END IF;
    IF p_rent_includes_vat THEN
      v_basis := 'gross';
    ELSE
      v_amount := round(l.monthly_rent * (1 + l.vat_rate / 100), 2);
    END IF;
  END IF;
  v_month := date_trunc('month', greatest(p_from, l.start_date))::date;
  WHILE v_month <= least(p_to, l.end_date) LOOP
    v_due := v_month + (least(greatest(coalesce(l.payment_day, 1), 1), 28) - 1);
    INSERT INTO billing_charges (manager_id, property_id, unit_id, tenant_id, lease_id, category, description, amount,
                                 frequency, due_date, period_start, period_end, vat_applicable, vat_rate, amount_basis, status)
    VALUES (l.manager_id, l.property_id, l.unit_id, l.tenant_id, l.id, 'rent',
            'שכירות ' || to_char(v_month, 'MM/YYYY'), v_amount, 'monthly', v_due, v_month,
            (v_month + interval '1 month - 1 day')::date, coalesce(l.include_vat, false),
            CASE WHEN l.include_vat THEN l.vat_rate END, v_basis, 'open')
    ON CONFLICT (lease_id, period_start) WHERE category = 'rent' AND status <> 'void' DO NOTHING;
    IF FOUND THEN
      n := n + 1;
    END IF;
    v_month := (v_month + interval '1 month')::date;
  END LOOP;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_record_receipt(text, uuid, uuid, finance_payment_method_kind, numeric, timestamptz, text, text, text, jsonb) FROM public, anon;
REVOKE ALL ON FUNCTION public.finance_allocate_receipt(uuid, jsonb) FROM public, anon;
REVOKE ALL ON FUNCTION public.finance_void_receipt(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.finance_generate_rent_charges(uuid, date, date, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finance_record_receipt(text, uuid, uuid, finance_payment_method_kind, numeric, timestamptz, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finance_allocate_receipt(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finance_void_receipt(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finance_generate_rent_charges(uuid, date, date, boolean) TO authenticated;

