-- STAGE 3b APPLY+VERIFY — single transaction with stop conditions
-- Target: ynpdtbgmbunntckqmcaf only.
-- Requires Stage 3. Does not record the migration. Persist gate stays OFF.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'stage 3b preflight failed: atomic rpc missing';
  END IF;
  IF to_regprocedure('public.apply_lease_contract_fields(uuid,jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'stage 3b preflight failed: contract fields rpc already exists';
  END IF;
  IF coalesce((SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton), true) THEN
    RAISE EXCEPTION 'stage 3b preflight failed: persist gate is not off';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'stage 3b preflight failed: business counts changed';
  END IF;
END;
$$;

-- STAGE 3b APPLY — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Missing document values never overwrite existing lease columns.
-- Zero and false are stored when present. Present values update existing columns only when fields_approved is true.
-- Required before persist when contract_fields are sent in the atomic payload.
-- Authenticated clients cannot EXECUTE this function directly; only the atomic persist RPC may call it.
-- The persist gate is checked so a secondary RPC cannot bypass a closed write gate.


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
  IF NOT public.lease_persist_writes_enabled() THEN
    RAISE EXCEPTION 'lease persist writes are not approved';
  END IF;
  IF public.admin_is_user_banned(v_uid) THEN
    RAISE EXCEPTION 'user is banned';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND coalesce(p.is_active, true) = false
  ) THEN
    RAISE EXCEPTION 'user is inactive';
  END IF;
  IF p_lease_id IS NULL OR p_fields IS NULL THEN
    RAISE EXCEPTION 'missing lease contract fields';
  END IF;

  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease update not permitted';
  END IF;
  IF v_lease.property_id IS NULL THEN
    IF v_lease.manager_id IS DISTINCT FROM v_uid AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'lease update not permitted';
    END IF;
  ELSIF NOT (
    public.owns_property(v_lease.property_id)
    OR public.has_property_share(v_lease.property_id, 'edit')
    OR public.is_admin()
  ) THEN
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
        WHEN NOT (p_fields ? 'payment_frequency') OR nullif(p_fields->>'payment_frequency', '') IS NULL THEN payment_frequency
        WHEN v_approved OR payment_frequency IS NULL OR payment_frequency = '' THEN nullif(p_fields->>'payment_frequency', '')
        ELSE payment_frequency
      END,
      payment_day = CASE
        WHEN NOT (p_fields ? 'payment_day') OR p_fields->'payment_day' = 'null'::jsonb OR nullif(p_fields->>'payment_day', '') IS NULL THEN payment_day
        WHEN v_approved OR payment_day IS NULL THEN (p_fields->>'payment_day')::integer
        ELSE payment_day
      END,
      index_linked = CASE
        WHEN NOT (p_fields ? 'index_linked') OR p_fields->'index_linked' = 'null'::jsonb THEN index_linked
        WHEN v_approved OR index_linked IS NULL THEN (p_fields->>'index_linked')::boolean
        ELSE index_linked
      END,
      index_base = CASE
        WHEN NOT (p_fields ? 'index_base') OR p_fields->'index_base' = 'null'::jsonb OR nullif(p_fields->>'index_base', '') IS NULL THEN index_base
        WHEN v_approved OR index_base IS NULL THEN (p_fields->>'index_base')::numeric
        ELSE index_base
      END,
      rent_increase_type = CASE
        WHEN NOT (p_fields ? 'rent_increase_type') OR nullif(p_fields->>'rent_increase_type', '') IS NULL THEN rent_increase_type
        WHEN v_approved OR rent_increase_type IS NULL OR rent_increase_type = '' THEN nullif(p_fields->>'rent_increase_type', '')
        ELSE rent_increase_type
      END,
      rent_increase_value = CASE
        WHEN NOT (p_fields ? 'rent_increase_value') OR p_fields->'rent_increase_value' = 'null'::jsonb OR nullif(p_fields->>'rent_increase_value', '') IS NULL THEN rent_increase_value
        WHEN v_approved OR rent_increase_value IS NULL THEN (p_fields->>'rent_increase_value')::numeric
        ELSE rent_increase_value
      END,
      rent_increase_frequency = CASE
        WHEN NOT (p_fields ? 'rent_increase_frequency') OR nullif(p_fields->>'rent_increase_frequency', '') IS NULL THEN rent_increase_frequency
        WHEN v_approved OR rent_increase_frequency IS NULL OR rent_increase_frequency = '' THEN nullif(p_fields->>'rent_increase_frequency', '')
        ELSE rent_increase_frequency
      END,
      security_deposit_type = CASE
        WHEN NOT (p_fields ? 'security_deposit_type') OR nullif(p_fields->>'security_deposit_type', '') IS NULL THEN security_deposit_type
        WHEN v_approved OR security_deposit_type IS NULL OR security_deposit_type = '' THEN nullif(p_fields->>'security_deposit_type', '')
        ELSE security_deposit_type
      END,
      security_deposit_amount = CASE
        WHEN NOT (p_fields ? 'security_deposit_amount') OR p_fields->'security_deposit_amount' = 'null'::jsonb OR nullif(p_fields->>'security_deposit_amount', '') IS NULL THEN security_deposit_amount
        WHEN v_approved OR security_deposit_amount IS NULL THEN (p_fields->>'security_deposit_amount')::numeric
        ELSE security_deposit_amount
      END,
      security_deposit_details = CASE
        WHEN NOT (p_fields ? 'security_deposit_details') OR nullif(p_fields->>'security_deposit_details', '') IS NULL THEN security_deposit_details
        WHEN v_approved OR security_deposit_details IS NULL OR security_deposit_details = '' THEN nullif(p_fields->>'security_deposit_details', '')
        ELSE security_deposit_details
      END,
      security_check_amount = CASE
        WHEN NOT (p_fields ? 'security_check_amount') OR p_fields->'security_check_amount' = 'null'::jsonb OR nullif(p_fields->>'security_check_amount', '') IS NULL THEN security_check_amount
        WHEN v_approved OR security_check_amount IS NULL THEN (p_fields->>'security_check_amount')::numeric
        ELSE security_check_amount
      END,
      security_check_details = CASE
        WHEN NOT (p_fields ? 'security_check_details') OR nullif(p_fields->>'security_check_details', '') IS NULL THEN security_check_details
        WHEN v_approved OR security_check_details IS NULL OR security_check_details = '' THEN nullif(p_fields->>'security_check_details', '')
        ELSE security_check_details
      END,
      special_terms = CASE
        WHEN NOT (p_fields ? 'special_terms') OR nullif(p_fields->>'special_terms', '') IS NULL THEN special_terms
        WHEN v_approved OR special_terms IS NULL OR special_terms = '' THEN nullif(p_fields->>'special_terms', '')
        ELSE special_terms
      END,
      notice_period_days = CASE
        WHEN NOT (p_fields ? 'notice_period_days') OR p_fields->'notice_period_days' = 'null'::jsonb OR nullif(p_fields->>'notice_period_days', '') IS NULL THEN notice_period_days
        WHEN v_approved OR notice_period_days IS NULL THEN (p_fields->>'notice_period_days')::integer
        ELSE notice_period_days
      END,
      terms = v_terms,
      updated_at = now()
  WHERE id = p_lease_id;

  RETURN jsonb_build_object('ok', true, 'lease_id', p_lease_id, 'fields_approved', v_approved);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_lease_contract_fields(uuid, jsonb) FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regprocedure('public.apply_lease_contract_fields(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'stage 3b verify failed: contract fields rpc missing';
  END IF;
  IF has_function_privilege('authenticated', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'stage 3b verify failed: direct execute granted';
  END IF;
  IF coalesce((SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton), true) THEN
    RAISE EXCEPTION 'stage 3b verify failed: persist gate is not off';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'stage 3b verify failed: business counts changed';
  END IF;
END;
$$;

COMMIT;

SELECT 'stage3b_apply_and_verify' AS check_name, 'passed' AS actual, 'passed' AS expected;
