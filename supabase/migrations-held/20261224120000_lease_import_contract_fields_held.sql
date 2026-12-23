-- HELD. Do not apply without owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Writes remaining lease contract fields after apply_lease_import_atomic.
-- Missing document values never overwrite existing columns.
-- Does not enable persist.

CREATE OR REPLACE FUNCTION public.apply_lease_contract_fields(p_lease_id uuid, p_fields jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_lease public.leases%ROWTYPE;
  v_terms jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_lease_id IS NULL OR p_fields IS NULL THEN
    RAISE EXCEPTION 'missing lease contract fields';
  END IF;

  SELECT * INTO v_lease
  FROM public.leases
  WHERE id = p_lease_id
    AND (manager_id = v_uid OR public.is_admin());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease update not permitted';
  END IF;

  v_terms := coalesce(v_lease.terms, '{}'::jsonb);
  IF p_fields ? 'terms' AND jsonb_typeof(p_fields->'terms') = 'object' THEN
    v_terms := v_terms || (
      SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
      FROM jsonb_each(p_fields->'terms')
      WHERE value IS NOT NULL AND value <> 'null'::jsonb AND value <> '""'::jsonb
        AND (NOT v_terms ? key OR v_terms->key IS NULL OR v_terms->>key = '')
    );
  END IF;

  UPDATE public.leases
  SET payment_frequency = coalesce(payment_frequency, nullif(p_fields->>'payment_frequency', '')),
      payment_day = coalesce(payment_day, nullif(p_fields->>'payment_day', '')::integer),
      index_linked = coalesce(index_linked, CASE WHEN p_fields ? 'index_linked' THEN (p_fields->>'index_linked')::boolean ELSE NULL END),
      index_base = coalesce(index_base, nullif(p_fields->>'index_base', '')::numeric),
      rent_increase_type = coalesce(rent_increase_type, nullif(p_fields->>'rent_increase_type', '')),
      rent_increase_value = coalesce(rent_increase_value, nullif(p_fields->>'rent_increase_value', '')::numeric),
      rent_increase_frequency = coalesce(rent_increase_frequency, nullif(p_fields->>'rent_increase_frequency', '')),
      security_deposit_type = coalesce(security_deposit_type, nullif(p_fields->>'security_deposit_type', '')),
      security_deposit_amount = coalesce(security_deposit_amount, nullif(p_fields->>'security_deposit_amount', '')::numeric),
      security_deposit_details = coalesce(security_deposit_details, nullif(p_fields->>'security_deposit_details', '')),
      security_check_amount = coalesce(security_check_amount, nullif(p_fields->>'security_check_amount', '')::numeric),
      security_check_details = coalesce(security_check_details, nullif(p_fields->>'security_check_details', '')),
      special_terms = coalesce(special_terms, nullif(p_fields->>'special_terms', '')),
      notice_period_days = coalesce(notice_period_days, nullif(p_fields->>'notice_period_days', '')::integer),
      terms = v_terms,
      updated_at = now()
  WHERE id = p_lease_id;

  RETURN jsonb_build_object('ok', true, 'lease_id', p_lease_id);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_lease_contract_fields(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_lease_contract_fields(uuid, jsonb) TO authenticated;
