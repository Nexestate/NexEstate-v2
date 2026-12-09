-- PREP ONLY — do not apply to production (ynpdtbgmbunntckqmcaf) without explicit approval.
-- Atomic lease renewal + scheduled activation for future start dates.

ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS renewal_of_lease_id uuid REFERENCES public.leases (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS leases_renewal_of_lease_id_idx ON public.leases (renewal_of_lease_id);

CREATE OR REPLACE FUNCTION public.activate_due_scheduled_leases()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := current_date;
  v_rec record;
  activated_count integer := 0;
BEGIN
  FOR v_rec IN
    SELECT l.id, l.renewal_of_lease_id, l.unit_id
    FROM public.leases l
    WHERE l.is_active = false
      AND l.start_date <= v_today
      AND l.end_date >= v_today
    ORDER BY l.start_date
    FOR UPDATE SKIP LOCKED
  LOOP
    IF v_rec.unit_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.leases o
      WHERE o.unit_id = v_rec.unit_id
        AND o.is_active = true
        AND o.id <> v_rec.id
        AND (v_rec.renewal_of_lease_id IS NULL OR o.id <> v_rec.renewal_of_lease_id)
    ) THEN
      CONTINUE;
    END IF;

    UPDATE public.leases SET is_active = true, updated_at = now() WHERE id = v_rec.id;

    IF v_rec.renewal_of_lease_id IS NOT NULL THEN
      UPDATE public.leases SET is_active = false, updated_at = now()
      WHERE id = v_rec.renewal_of_lease_id AND is_active = true;
    END IF;

    activated_count := activated_count + 1;
  END LOOP;

  RETURN activated_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.renew_lease_atomic(
  p_previous_lease_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_close_previous boolean DEFAULT true,
  p_include_vat boolean DEFAULT NULL,
  p_vat_rate numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev public.leases%ROWTYPE;
  v_new_id uuid;
  v_today date := current_date;
BEGIN
  SELECT * INTO v_prev FROM public.leases WHERE id = p_previous_lease_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previous lease not found';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'invalid date range';
  END IF;

  IF p_start_date > v_today THEN
    p_close_previous := false;
  END IF;

  IF v_prev.unit_id IS NOT NULL AND p_start_date <= v_today AND EXISTS (
    SELECT 1 FROM public.leases o
    WHERE o.unit_id = v_prev.unit_id
      AND o.is_active = true
      AND o.id <> p_previous_lease_id
  ) THEN
    RAISE EXCEPTION 'active lease conflict on unit';
  END IF;

  INSERT INTO public.leases (
    manager_id, property_id, unit_id, tenant_id,
    start_date, end_date, monthly_rent, include_vat, vat_rate, is_active, renewal_of_lease_id
  )
  VALUES (
    v_prev.manager_id, v_prev.property_id, v_prev.unit_id, v_prev.tenant_id,
    p_start_date, p_end_date, p_monthly_rent,
    COALESCE(p_include_vat, v_prev.include_vat),
    CASE
      WHEN COALESCE(p_include_vat, v_prev.include_vat) THEN COALESCE(p_vat_rate, v_prev.vat_rate)
      ELSE NULL
    END,
    p_start_date <= v_today,
    p_previous_lease_id
  )
  RETURNING id INTO v_new_id;

  IF p_close_previous THEN
    UPDATE public.leases SET is_active = false, updated_at = now() WHERE id = p_previous_lease_id;
  END IF;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_due_scheduled_leases() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_due_scheduled_leases() TO service_role;

REVOKE ALL ON FUNCTION public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric) TO authenticated;