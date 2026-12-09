-- DRAFT ONLY — Finance Phase C/D. Local after 20261209230000. Migration id: 20261209233100 (was 20261209240000).
-- Prod ynpdtbgmbunntckqmcaf — explicit approval required.

-- Historical tariffs per meter
CREATE TABLE IF NOT EXISTS meter_tariffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  meter_id uuid NOT NULL REFERENCES property_meters(id) ON DELETE CASCADE,
  effective_from date NOT NULL,
  tariff_per_unit numeric(12, 4) NOT NULL CHECK (tariff_per_unit >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meter_id, effective_from)
);

ALTER TABLE meter_tariffs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS meter_tariffs_rw ON meter_tariffs;
CREATE POLICY meter_tariffs_rw ON meter_tariffs
  FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin()) WITH CHECK (manager_id = auth.uid());

-- Shared meter split per reading (sums to 100% before charge)
CREATE TABLE IF NOT EXISTS meter_reading_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reading_id uuid NOT NULL REFERENCES meter_readings(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lease_id uuid REFERENCES leases(id) ON DELETE SET NULL,
  share_percent numeric(7, 4) NOT NULL CHECK (share_percent > 0 AND share_percent <= 100),
  amount numeric(12, 2),
  charge_id uuid REFERENCES billing_charges(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS meter_reading_alloc_charge_idx
  ON meter_reading_allocations (reading_id, tenant_id) WHERE charge_id IS NOT NULL;

ALTER TABLE meter_reading_allocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS meter_reading_alloc_rw ON meter_reading_allocations;
CREATE POLICY meter_reading_alloc_rw ON meter_reading_allocations
  FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin()) WITH CHECK (manager_id = auth.uid());

DROP TRIGGER IF EXISTS finance_assert_refs ON meter_reading_allocations;
CREATE TRIGGER finance_assert_refs BEFORE INSERT OR UPDATE ON meter_reading_allocations
  FOR EACH ROW EXECUTE FUNCTION public.finance_assert_refs();

-- One non-void reading per meter per calendar date
DROP INDEX IF EXISTS meter_readings_meter_date_idx;
CREATE UNIQUE INDEX IF NOT EXISTS meter_readings_meter_date_active_idx
  ON meter_readings (meter_id, reading_date) WHERE status NOT IN ('void');
CREATE INDEX IF NOT EXISTS meter_readings_meter_date_idx ON meter_readings(meter_id, reading_date DESC);

-- Recurring ancillary charges from catalog (per lease)
CREATE TABLE IF NOT EXISTS lease_ancillary_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  lease_id uuid NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  catalog_item_id uuid NOT NULL REFERENCES charge_catalog_items(id) ON DELETE CASCADE,
  custom_amount numeric(12, 2),
  billing_day int NOT NULL DEFAULT 1 CHECK (billing_day BETWEEN 1 AND 28),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lease_id, catalog_item_id)
);

ALTER TABLE lease_ancillary_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lease_ancillary_sub_rw ON lease_ancillary_subscriptions;
CREATE POLICY lease_ancillary_sub_rw ON lease_ancillary_subscriptions
  FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin()) WITH CHECK (manager_id = auth.uid());

DROP TRIGGER IF EXISTS finance_assert_refs ON lease_ancillary_subscriptions;
CREATE TRIGGER finance_assert_refs BEFORE INSERT OR UPDATE ON lease_ancillary_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.finance_assert_refs();

ALTER TABLE billing_charges ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Per-tenant uniqueness (shared meters create one charge per tenant per reading)
DROP INDEX IF EXISTS billing_charges_meter_reading_idx;
CREATE UNIQUE INDEX IF NOT EXISTS billing_charges_meter_reading_tenant_idx
  ON billing_charges ((metadata->>'meter_reading_id'), tenant_id)
  WHERE metadata ? 'meter_reading_id' AND status <> 'void';

-- Resolve tariff for a reading date
CREATE OR REPLACE FUNCTION public.meter_tariff_at(p_meter_id uuid, p_on date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.tariff_per_unit
  FROM meter_tariffs t
  WHERE t.meter_id = p_meter_id AND t.effective_from <= p_on
  ORDER BY t.effective_from DESC
  LIMIT 1;
$$;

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
BEGIN
  SELECT * INTO r FROM meter_readings WHERE id = p_reading_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'finance_meter_reading_not_found' USING ERRCODE = 'P0001'; END IF;
  IF r.manager_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'finance_forbidden' USING ERRCODE = 'P0001';
  END IF;
  IF r.status <> 'confirmed' THEN RAISE EXCEPTION 'finance_meter_reading_not_confirmed' USING ERRCODE = 'P0001'; END IF;
  IF r.status = 'charged' OR r.charge_id IS NOT NULL THEN RAISE EXCEPTION 'finance_meter_already_charged' USING ERRCODE = 'P0001'; END IF;

  SELECT * INTO m FROM property_meters WHERE id = r.meter_id;
  cat := CASE m.kind WHEN 'electricity' THEN 'electricity' WHEN 'water' THEN 'water' WHEN 'gas' THEN 'gas' END;

  v_tariff := coalesce(r.tariff_per_unit, meter_tariff_at(m.id, r.reading_date));
  v_amount := coalesce(r.amount, CASE WHEN v_tariff IS NOT NULL THEN round(r.consumption * v_tariff, 2) END);
  IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'finance_meter_amount_missing' USING ERRCODE = 'P0001'; END IF;

  IF m.is_shared THEN
    SELECT coalesce(sum(share_percent), 0) INTO v_total_share FROM meter_reading_allocations WHERE reading_id = r.id;
    IF v_total_share <> 100 THEN RAISE EXCEPTION 'finance_meter_allocations_incomplete' USING ERRCODE = 'P0001'; END IF;
    FOR alloc IN SELECT * FROM meter_reading_allocations WHERE reading_id = r.id LOOP
      v_amount := round(r.consumption * coalesce(v_tariff, 0) * (alloc.share_percent / 100.0), 2);
      IF alloc.amount IS NOT NULL THEN v_amount := alloc.amount; END IF;
      INSERT INTO billing_charges (
        manager_id, tenant_id, lease_id, property_id, unit_id, category, description, amount, frequency, due_date,
        vat_applicable, amount_basis, payee_type, status, metadata)
      VALUES (
        r.manager_id, alloc.tenant_id, alloc.lease_id, m.property_id, alloc.unit_id, cat,
        format('צריכת %s — %s', m.meter_number, r.reading_date::text),
        v_amount, 'one_time', r.reading_date, false, 'gross', 'landlord', 'open',
        jsonb_build_object('meter_reading_id', r.id, 'meter_id', m.id))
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
      jsonb_build_object('meter_reading_id', r.id, 'meter_id', m.id))
    RETURNING id INTO v_charge_id;
    v_ids := array_append(v_ids, v_charge_id);
  END IF;

  UPDATE meter_readings SET status = 'charged', charge_id = v_ids[1], amount = coalesce(r.amount, v_amount), tariff_per_unit = v_tariff WHERE id = r.id;
  RETURN v_ids;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_charge_meter_reading(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finance_charge_meter_reading(uuid) TO authenticated;

-- Idempotent recurring ancillary for a month (catalog subscription)
CREATE OR REPLACE FUNCTION public.finance_generate_ancillary_charges(p_lease_id uuid, p_month date)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  l leases%ROWTYPE;
  sub RECORD;
  cat charge_catalog_items%ROWTYPE;
  v_amount numeric;
  v_due date;
  v_created int := 0;
BEGIN
  SELECT * INTO l FROM leases WHERE id = p_lease_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'finance_lease_not_found' USING ERRCODE = 'P0001'; END IF;
  IF l.manager_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'finance_forbidden' USING ERRCODE = 'P0001';
  END IF;

  FOR sub IN
    SELECT s.* FROM lease_ancillary_subscriptions s WHERE s.lease_id = p_lease_id AND s.is_active
  LOOP
    SELECT * INTO cat FROM charge_catalog_items WHERE id = sub.catalog_item_id AND is_active;
    IF NOT FOUND THEN CONTINUE; END IF;
    v_amount := coalesce(sub.custom_amount, cat.default_amount);
    IF v_amount IS NULL OR v_amount <= 0 THEN CONTINUE; END IF;
    v_due := make_date(extract(year from p_month)::int, extract(month from p_month)::int, least(sub.billing_day, 28));
    IF EXISTS (
      SELECT 1 FROM billing_charges c
      WHERE c.lease_id = p_lease_id AND c.catalog_item_id = sub.catalog_item_id
        AND c.period_start = date_trunc('month', p_month)::date AND c.status <> 'void'
    ) THEN
      CONTINUE;
    END IF;
    INSERT INTO billing_charges (
      manager_id, tenant_id, lease_id, property_id, unit_id, catalog_item_id, category, description,
      amount, frequency, due_date, period_start, vat_applicable, vat_rate, amount_basis, payee_type, status)
    VALUES (
      l.manager_id, l.tenant_id, l.id, l.property_id, l.unit_id, cat.id, cat.category, cat.label,
      v_amount, cat.default_frequency, v_due, date_trunc('month', p_month)::date,
      cat.vat_applicable, cat.vat_rate, cat.amount_basis, 'landlord', 'open');
    v_created := v_created + 1;
  END LOOP;
  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_generate_ancillary_charges(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finance_generate_ancillary_charges(uuid, date) TO authenticated;