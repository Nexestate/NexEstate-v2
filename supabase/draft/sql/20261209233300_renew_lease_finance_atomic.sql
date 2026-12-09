-- DRAFT #21 + #52 — single transaction: renewal lease + finance term copy (instruments/ancillary only).
-- Apply after 20261209233200_finance_renewal_and_meter_alloc.sql (local only).

ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS renewal_of_lease_id uuid REFERENCES public.leases(id) ON DELETE SET NULL;

ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS renewal_idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS leases_renewal_idempotency_uniq
  ON public.leases (manager_id, renewal_idempotency_key)
  WHERE renewal_idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.renew_lease_with_finance_atomic(
  p_previous_lease_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_close_previous boolean DEFAULT true,
  p_include_vat boolean DEFAULT NULL,
  p_vat_rate numeric DEFAULT NULL,
  p_copy_finance boolean DEFAULT true,
  p_idempotency_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev public.leases%rowtype;
  v_new_id uuid;
  v_today date := current_date;
  v_close boolean := p_close_previous;
BEGIN
  SELECT * INTO v_prev FROM public.leases WHERE id = p_previous_lease_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previous_lease_not_found' USING ERRCODE = 'P0001';
  END IF;

  IF v_prev.manager_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'renewal_forbidden' USING ERRCODE = 'P0001';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'invalid_date_range' USING ERRCODE = 'P0001';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_new_id
    FROM public.leases
    WHERE manager_id = v_prev.manager_id
      AND renewal_idempotency_key = p_idempotency_key
    LIMIT 1;
    IF FOUND THEN
      RETURN v_new_id;
    END IF;
  END IF;

  IF p_start_date > v_today THEN
    v_close := false;
  END IF;

  INSERT INTO public.leases (
    manager_id, property_id, unit_id, tenant_id,
    start_date, end_date, monthly_rent, include_vat, vat_rate, is_active,
    renewal_of_lease_id, renewal_idempotency_key
  )
  VALUES (
    v_prev.manager_id, v_prev.property_id, v_prev.unit_id, v_prev.tenant_id,
    p_start_date, p_end_date, p_monthly_rent,
    COALESCE(p_include_vat, v_prev.include_vat),
    CASE WHEN COALESCE(p_include_vat, v_prev.include_vat)
      THEN COALESCE(p_vat_rate, v_prev.vat_rate) ELSE NULL END,
    p_start_date <= v_today,
    p_previous_lease_id,
    p_idempotency_key
  )
  RETURNING id INTO v_new_id;

  IF v_close THEN
    UPDATE public.leases SET is_active = false, updated_at = now() WHERE id = p_previous_lease_id;
  END IF;

  IF p_copy_finance THEN
    PERFORM public.finance_copy_renewal_terms(p_previous_lease_id, v_new_id);
  END IF;

  RETURN v_new_id;
END;
$$;

COMMENT ON FUNCTION public.renew_lease_with_finance_atomic IS
  'Atomic renewal + optional finance_copy_renewal_terms; idempotent via p_idempotency_key per manager.';

REVOKE ALL ON FUNCTION public.renew_lease_with_finance_atomic(
  uuid, date, date, numeric, boolean, boolean, numeric, boolean, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_lease_with_finance_atomic(
  uuid, date, date, numeric, boolean, boolean, numeric, boolean, text
) TO authenticated;