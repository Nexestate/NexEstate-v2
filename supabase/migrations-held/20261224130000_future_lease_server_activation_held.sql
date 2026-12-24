-- HELD. Do not apply without owner approval.
-- Target: ynpdtbgmbunntckqmcaf only.
-- SUPERSEDED: Stage 3 apply now creates cancel_future_lease_atomic and activate_due_future_leases_batch.
-- Do not apply this file separately. Uses Asia/Jerusalem. Does not install pg_cron.

CREATE OR REPLACE FUNCTION public.activate_due_future_leases_batch(p_approved boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_row record;
  v_result jsonb;
  v_activated uuid[] := ARRAY[]::uuid[];
  v_blocked jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF coalesce(p_approved, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'future lease activation requires explicit approval';
  END IF;
  IF public.admin_is_user_banned(v_uid) THEN
    RAISE EXCEPTION 'user is banned';
  END IF;

  FOR v_row IN
    SELECT id
    FROM public.leases
    WHERE manager_id = v_uid
      AND is_active = false
      AND terminated_date IS NULL
      AND start_date <= v_today
    ORDER BY start_date, id
  LOOP
    BEGIN
      v_result := public.activate_due_future_lease_atomic(v_row.id, true);
      IF coalesce((v_result->>'ok')::boolean, false) THEN
        v_activated := array_append(v_activated, v_row.id);
      ELSE
        v_blocked := v_blocked || jsonb_build_array(jsonb_build_object('lease_id', v_row.id, 'result', v_result));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_blocked := v_blocked || jsonb_build_array(jsonb_build_object('lease_id', v_row.id, 'error', SQLERRM));
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'today', v_today,
    'activated', to_jsonb(v_activated),
    'blocked', v_blocked
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_future_lease_atomic(p_lease_id uuid, p_approved boolean, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_lease public.leases%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF coalesce(p_approved, false) IS NOT TRUE OR nullif(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'future lease cancellation requires approval and reason';
  END IF;

  SELECT * INTO v_lease
  FROM public.leases
  WHERE id = p_lease_id
    AND (manager_id = v_uid OR public.is_admin());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease cancel not permitted';
  END IF;
  IF v_lease.is_active OR v_lease.terminated_date IS NOT NULL THEN
    RAISE EXCEPTION 'only an inactive unterminated future lease can be cancelled';
  END IF;
  IF v_lease.start_date <= (now() AT TIME ZONE 'Asia/Jerusalem')::date THEN
    RAISE EXCEPTION 'due future lease must be activated or reviewed, not cancelled as future';
  END IF;

  UPDATE public.leases
  SET terminated_date = (now() AT TIME ZONE 'Asia/Jerusalem')::date,
      termination_reason = 'cancel_future_lease',
      notes = concat_ws(' · ', notes, p_reason),
      updated_at = now()
  WHERE id = p_lease_id;

  IF to_regclass('public.lease_rental_history') IS NOT NULL THEN
    INSERT INTO public.lease_rental_history (
      manager_id, property_id, unit_id, lease_id, tenant_id, operation, idempotency_key,
      effective_date, actor_user_id, approved_by_user_id, reason, notes
    ) VALUES (
      v_uid, v_lease.property_id, v_lease.unit_id, v_lease.id, v_lease.tenant_id,
      'future_cancellation', 'cancel-future:' || p_lease_id::text,
      v_lease.start_date, v_uid, v_uid, 'cancel_future_lease', p_reason
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object('ok', true, 'lease_id', p_lease_id);
END;
$$;

REVOKE ALL ON FUNCTION public.activate_due_future_leases_batch(boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_future_lease_atomic(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_due_future_leases_batch(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_future_lease_atomic(uuid, boolean, text) TO authenticated;
