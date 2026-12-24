-- HELD. Do not apply without owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Missing document values never overwrite existing columns.
-- Present values update existing columns only when fields_approved is true.
-- Authenticated clients cannot EXECUTE this function directly.
-- Does not enable persist.
-- STAGE 3b APPLY — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Missing document values never overwrite existing lease columns.
-- Present values update existing columns only when fields_approved is true.
-- Required before persist when contract_fields are sent in the atomic payload.
-- Authenticated clients cannot EXECUTE this function directly; only the atomic persist RPC may call it.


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
  v_approved boolean := coalesce((p_fields->>'fields_approved')::boolean, false);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_lease_id IS NULL OR p_fields IS NULL THEN
    RAISE EXCEPTION 'missing lease contract fields';
  END IF;

  SELECT * INTO v_lease FROM public.leases
  WHERE id = p_lease_id AND (manager_id = v_uid OR public.is_admin());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease update not permitted';
  END IF;

  v_terms := coalesce(v_lease.terms, '{}'::jsonb);
  IF p_fields ? 'terms' AND jsonb_typeof(p_fields->'terms') = 'object' THEN
    v_terms := v_terms || (
      SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
      FROM jsonb_each(p_fields->'terms')
      WHERE value IS NOT NULL AND value <> 'null'::jsonb AND value <> '""'::jsonb
        AND (
          v_approved
          OR NOT v_terms ? key
          OR v_terms->key IS NULL
          OR v_terms->>key = ''
        )
    );
  END IF;

  UPDATE public.leases
  SET payment_frequency = CASE
        WHEN nullif(p_fields->>'payment_frequency', '') IS NULL THEN payment_frequency
        WHEN v_approved OR payment_frequency IS NULL OR payment_frequency = '' THEN nullif(p_fields->>'payment_frequency', '')
        ELSE payment_frequency
      END,
      payment_day = CASE
        WHEN nullif(p_fields->>'payment_day', '') IS NULL THEN payment_day
        WHEN v_approved OR payment_day IS NULL THEN nullif(p_fields->>'payment_day', '')::integer
        ELSE payment_day
      END,
      index_linked = CASE
        WHEN NOT (p_fields ? 'index_linked') OR p_fields->'index_linked' = 'null'::jsonb THEN index_linked
        WHEN v_approved OR index_linked IS NULL THEN (p_fields->>'index_linked')::boolean
        ELSE index_linked
      END,
      index_base = CASE
        WHEN nullif(p_fields->>'index_base', '') IS NULL THEN index_base
        WHEN v_approved OR index_base IS NULL THEN nullif(p_fields->>'index_base', '')::numeric
        ELSE index_base
      END,
      rent_increase_type = CASE
        WHEN nullif(p_fields->>'rent_increase_type', '') IS NULL THEN rent_increase_type
        WHEN v_approved OR rent_increase_type IS NULL OR rent_increase_type = '' THEN nullif(p_fields->>'rent_increase_type', '')
        ELSE rent_increase_type
      END,
      rent_increase_value = CASE
        WHEN nullif(p_fields->>'rent_increase_value', '') IS NULL THEN rent_increase_value
        WHEN v_approved OR rent_increase_value IS NULL THEN nullif(p_fields->>'rent_increase_value', '')::numeric
        ELSE rent_increase_value
      END,
      rent_increase_frequency = CASE
        WHEN nullif(p_fields->>'rent_increase_frequency', '') IS NULL THEN rent_increase_frequency
        WHEN v_approved OR rent_increase_frequency IS NULL OR rent_increase_frequency = '' THEN nullif(p_fields->>'rent_increase_frequency', '')
        ELSE rent_increase_frequency
      END,
      security_deposit_type = CASE
        WHEN nullif(p_fields->>'security_deposit_type', '') IS NULL THEN security_deposit_type
        WHEN v_approved OR security_deposit_type IS NULL OR security_deposit_type = '' THEN nullif(p_fields->>'security_deposit_type', '')
        ELSE security_deposit_type
      END,
      security_deposit_amount = CASE
        WHEN nullif(p_fields->>'security_deposit_amount', '') IS NULL THEN security_deposit_amount
        WHEN v_approved OR security_deposit_amount IS NULL THEN nullif(p_fields->>'security_deposit_amount', '')::numeric
        ELSE security_deposit_amount
      END,
      security_deposit_details = CASE
        WHEN nullif(p_fields->>'security_deposit_details', '') IS NULL THEN security_deposit_details
        WHEN v_approved OR security_deposit_details IS NULL OR security_deposit_details = '' THEN nullif(p_fields->>'security_deposit_details', '')
        ELSE security_deposit_details
      END,
      security_check_amount = CASE
        WHEN nullif(p_fields->>'security_check_amount', '') IS NULL THEN security_check_amount
        WHEN v_approved OR security_check_amount IS NULL THEN nullif(p_fields->>'security_check_amount', '')::numeric
        ELSE security_check_amount
      END,
      security_check_details = CASE
        WHEN nullif(p_fields->>'security_check_details', '') IS NULL THEN security_check_details
        WHEN v_approved OR security_check_details IS NULL OR security_check_details = '' THEN nullif(p_fields->>'security_check_details', '')
        ELSE security_check_details
      END,
      special_terms = CASE
        WHEN nullif(p_fields->>'special_terms', '') IS NULL THEN special_terms
        WHEN v_approved OR special_terms IS NULL OR special_terms = '' THEN nullif(p_fields->>'special_terms', '')
        ELSE special_terms
      END,
      notice_period_days = CASE
        WHEN nullif(p_fields->>'notice_period_days', '') IS NULL THEN notice_period_days
        WHEN v_approved OR notice_period_days IS NULL THEN nullif(p_fields->>'notice_period_days', '')::integer
        ELSE notice_period_days
      END,
      terms = v_terms,
      updated_at = now()
  WHERE id = p_lease_id;

  RETURN jsonb_build_object('ok', true, 'lease_id', p_lease_id, 'fields_approved', v_approved);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_lease_contract_fields(uuid, jsonb) FROM PUBLIC, anon, authenticated;

