-- Repair drift: ensure rent charge RPC uses leases.monthly_rent_amount_basis (not p_rent_includes_vat).
-- Idempotent on production (already 3-arg) and fixes local stacks stuck on 4-arg overload.

DROP FUNCTION IF EXISTS public.finance_generate_rent_charges(uuid, date, date, boolean);
DROP FUNCTION IF EXISTS public.finance_generate_rent_charges(uuid, date, date);

CREATE OR REPLACE FUNCTION public.finance_generate_rent_charges(p_lease_id uuid, p_from date, p_to date)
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
      v_amount := round(l.monthly_rent * (1 + l.vat_rate / 100.0), 2);
    END IF;
  END IF;

  v_month := date_trunc('month', greatest(p_from, l.start_date))::date;
  WHILE v_month <= least(p_to, l.end_date) LOOP
    v_due := v_month + (least(greatest(coalesce(l.payment_day, 1), 1), 28) - 1);
    INSERT INTO billing_charges (
      manager_id, property_id, unit_id, tenant_id, lease_id, category, description, amount,
      frequency, due_date, period_start, period_end, vat_applicable, vat_rate, amount_basis, status
    )
    VALUES (
      l.manager_id, l.property_id, l.unit_id, l.tenant_id, l.id, 'rent',
      'שכירות ' || to_char(v_month, 'MM/YYYY'), v_amount, 'monthly', v_due, v_month,
      (v_month + interval '1 month - 1 day')::date, coalesce(l.include_vat, false),
      CASE WHEN l.include_vat THEN l.vat_rate END, v_basis, 'open'
    )
    ON CONFLICT (lease_id, period_start) WHERE category = 'rent' AND status <> 'void' DO NOTHING
    RETURNING true INTO inserted;
    IF inserted THEN
      n := n + 1;
    END IF;
    v_month := (v_month + interval '1 month')::date;
  END LOOP;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_generate_rent_charges(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finance_generate_rent_charges(uuid, date, date) TO authenticated;