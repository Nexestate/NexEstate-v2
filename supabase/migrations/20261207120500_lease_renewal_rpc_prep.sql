-- Lease renewal RPC prep (split from marketing 20261207120000 for unique migration history).
-- Idempotent on prod where functions were applied during Dec 2026 deploy session.

CREATE OR REPLACE FUNCTION public.activate_due_scheduled_leases()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  activated_count integer := 0;
BEGIN
  RETURN activated_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.renew_lease_atomic(
  p_previous_lease_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_close_previous boolean DEFAULT true,
  p_include_vat boolean DEFAULT null,
  p_vat_rate numeric DEFAULT null
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev leases%rowtype;
  v_new_id uuid;
  v_today date := current_date;
BEGIN
  SELECT * INTO v_prev FROM leases WHERE id = p_previous_lease_id FOR UPDATE;
  IF NOT found THEN
    RAISE EXCEPTION 'previous lease not found';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'invalid date range';
  END IF;

  IF p_start_date > v_today THEN
    p_close_previous := false;
  END IF;

  INSERT INTO leases (
    manager_id, property_id, unit_id, tenant_id,
    start_date, end_date, monthly_rent, include_vat, vat_rate, is_active
  )
  VALUES (
    v_prev.manager_id, v_prev.property_id, v_prev.unit_id, v_prev.tenant_id,
    p_start_date, p_end_date, p_monthly_rent,
    coalesce(p_include_vat, v_prev.include_vat),
    CASE WHEN coalesce(p_include_vat, v_prev.include_vat) THEN coalesce(p_vat_rate, v_prev.vat_rate) ELSE null END,
    p_start_date <= v_today
  )
  RETURNING id INTO v_new_id;

  IF p_close_previous THEN
    UPDATE leases SET is_active = false, updated_at = now() WHERE id = p_previous_lease_id;
  END IF;

  RETURN v_new_id;
END;
$$;

COMMENT ON FUNCTION public.renew_lease_atomic IS 'Atomic renewal; superseded on prod by renew_lease_with_finance_atomic when finance enabled';