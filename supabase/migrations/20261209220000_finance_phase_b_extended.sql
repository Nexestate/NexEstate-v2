-- DRAFT ONLY — Finance Phase B extensions (local). After 20261209210000_finance_phase_b_services.sql
-- Target prod ynpdtbgmbunntckqmcaf — owner approval required. Does not change existing lease.monthly_rent amounts.

DO $$ BEGIN
  CREATE TYPE finance_rent_amount_basis AS ENUM ('net', 'gross', 'unknown');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE leases
  ADD COLUMN IF NOT EXISTS monthly_rent_amount_basis finance_rent_amount_basis NOT NULL DEFAULT 'unknown';

COMMENT ON COLUMN leases.monthly_rent_amount_basis IS 'How monthly_rent relates to VAT when include_vat=true. unknown requires explicit UI choice before rent charge generation.';

-- Catalog defaults per manager (custom rows use category=custom + label)
CREATE UNIQUE INDEX IF NOT EXISTS charge_catalog_manager_label_idx
  ON charge_catalog_items (manager_id, lower(label))
  WHERE is_active = true;

-- Preferred payment method per charge category at lease level (optional)
CREATE TABLE IF NOT EXISTS lease_charge_payment_prefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  lease_id uuid NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  category finance_charge_category NOT NULL,
  instrument_id uuid REFERENCES payment_instruments(id) ON DELETE SET NULL,
  method finance_payment_method_kind,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lease_id, category)
);

ALTER TABLE lease_charge_payment_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY lease_charge_prefs_rw ON lease_charge_payment_prefs
  FOR ALL TO authenticated USING (manager_id = auth.uid()) WITH CHECK (manager_id = auth.uid());

DROP TRIGGER IF EXISTS finance_assert_refs ON lease_charge_payment_prefs;
CREATE TRIGGER finance_assert_refs BEFORE INSERT OR UPDATE ON lease_charge_payment_prefs
  FOR EACH ROW EXECUTE FUNCTION public.finance_assert_refs();

CREATE OR REPLACE VIEW public.finance_property_balances
WITH (security_invoker = true) AS
SELECT p.id AS property_id,
       coalesce(p.owner_id, p.broker_id) AS manager_id,
       coalesce(sum(b.remaining_amount) FILTER (WHERE b.due_date <= current_date), 0)::numeric(12,2) AS debt_due,
       coalesce(sum(b.remaining_amount), 0)::numeric(12,2) AS outstanding,
       count(b.id) FILTER (WHERE b.remaining_amount > 0) AS open_charges
FROM properties p
LEFT JOIN finance_charge_balances b
  ON b.property_id = p.id AND b.status NOT IN ('void', 'draft', 'written_off')
GROUP BY p.id, p.owner_id, p.broker_id;

GRANT SELECT ON public.finance_property_balances TO authenticated;

-- Rent generation uses lease.monthly_rent_amount_basis when include_vat (no per-run guess when set).
DROP FUNCTION IF EXISTS public.finance_generate_rent_charges(uuid, date, date, boolean);
CREATE OR REPLACE FUNCTION public.finance_generate_rent_charges(p_lease_id uuid, p_from date, p_to date)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  l leases%ROWTYPE;
  v_month date;
  v_due date;
  v_amount numeric;
  v_basis text := 'net';
  v_includes_vat boolean;
  n integer := 0;
  inserted boolean;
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
    IF l.monthly_rent_amount_basis = 'unknown' THEN
      RAISE EXCEPTION 'finance_rent_vat_basis_required' USING ERRCODE = 'P0001';
    END IF;
    v_includes_vat := l.monthly_rent_amount_basis = 'gross';
    IF v_includes_vat THEN
      v_basis := 'gross';
    ELSIF l.vat_rate IS NOT NULL THEN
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
    ON CONFLICT (lease_id, period_start) WHERE category = 'rent' AND status <> 'void' DO NOTHING
    RETURNING true INTO inserted;
    IF inserted THEN n := n + 1; END IF;
    v_month := (v_month + interval '1 month')::date;
  END LOOP;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_generate_rent_charges(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finance_generate_rent_charges(uuid, date, date) TO authenticated;