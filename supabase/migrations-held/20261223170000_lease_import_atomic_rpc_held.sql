-- HELD. Do not apply without owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Atomic lease-import persist. Requires lease_rental_history.
-- Does not transfer payments, debts, guarantees, or deposits between tenants.
-- Does not enable VITE_ENABLE_AI_LEASE_PERSIST.
-- Matches production enums: tenant_type, tenant_status, finance_rent_amount_basis.

CREATE OR REPLACE FUNCTION public.apply_lease_import_atomic(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_key text := nullif(trim(p_payload->>'idempotency_key'), '');
  v_operation text := nullif(trim(p_payload->>'operation'), '');
  v_property_id uuid := nullif(p_payload->>'property_id', '')::uuid;
  v_unit_id uuid := nullif(p_payload->>'unit_id', '')::uuid;
  v_tenant_id uuid := nullif(p_payload->>'tenant_id', '')::uuid;
  v_lease_id uuid := nullif(p_payload->>'lease_id', '')::uuid;
  v_previous_lease_id uuid := nullif(p_payload->>'previous_lease_id', '')::uuid;
  v_start date := nullif(p_payload->>'start_date', '')::date;
  v_end date := nullif(p_payload->>'end_date', '')::date;
  v_agreed_end date := nullif(p_payload->>'agreed_end_date', '')::date;
  v_effective date := coalesce(nullif(p_payload->>'effective_date', '')::date, v_start);
  v_rent numeric := nullif(p_payload->>'monthly_rent', '')::numeric;
  v_deposit numeric := nullif(p_payload->>'deposit', '')::numeric;
  v_include_vat boolean := CASE WHEN p_payload ? 'include_vat' THEN (p_payload->>'include_vat')::boolean ELSE NULL END;
  v_vat_rate numeric := nullif(p_payload->>'vat_rate', '')::numeric;
  v_basis text := coalesce(nullif(p_payload->>'monthly_rent_amount_basis', ''), 'unknown');
  v_future boolean := coalesce((p_payload->>'is_future')::boolean, false) OR (v_start IS NOT NULL AND v_start > v_today);
  v_agreed_ok boolean := coalesce((p_payload->>'agreed_end_approved')::boolean, false);
  v_retro_ok boolean := coalesce((p_payload->>'retroactive_approved')::boolean, false);
  v_property public.properties%ROWTYPE;
  v_unit public.property_units%ROWTYPE;
  v_prev public.leases%ROWTYPE;
  v_existing public.lease_rental_history%ROWTYPE;
  v_new_lease_id uuid;
  v_overlap int;
  v_before jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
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
  IF v_key IS NULL OR v_operation IS NULL OR v_property_id IS NULL OR v_unit_id IS NULL THEN
    RAISE EXCEPTION 'missing required persist fields';
  END IF;
  IF v_operation NOT IN (
    'new_lease', 'update', 'tenant_replacement', 'future_lease', 'replace_lease',
    'lease_extension', 'import_annex', 'agreed_end'
  ) THEN
    RAISE EXCEPTION 'invalid persist operation';
  END IF;
  IF v_start IS NULL OR v_rent IS NULL THEN
    RAISE EXCEPTION 'missing start date or monthly rent';
  END IF;
  IF v_basis NOT IN ('net', 'gross', 'unknown') THEN
    RAISE EXCEPTION 'invalid rent amount basis';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'lease_rental_history is not available';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext(v_key));

  SELECT * INTO v_existing
  FROM public.lease_rental_history
  WHERE manager_id = v_uid AND idempotency_key = v_key;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'replayed', true,
      'lease_id', v_existing.lease_id,
      'tenant_id', v_existing.tenant_id,
      'unit_id', v_existing.unit_id,
      'history_id', v_existing.id
    );
  END IF;

  SELECT * INTO v_property FROM public.properties WHERE id = v_property_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'property not found';
  END IF;
  IF v_property.broker_id IS DISTINCT FROM v_uid
     AND v_property.owner_id IS DISTINCT FROM v_uid
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'property not permitted';
  END IF;

  SELECT * INTO v_unit FROM public.property_units WHERE id = v_unit_id FOR UPDATE;
  IF NOT FOUND OR v_unit.property_id IS DISTINCT FROM v_property_id THEN
    RAISE EXCEPTION 'unit not in property';
  END IF;

  IF v_tenant_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = v_tenant_id
        AND (t.manager_id = v_uid OR t.broker_id = v_uid OR public.is_admin())
    ) THEN
      RAISE EXCEPTION 'tenant not permitted';
    END IF;
  ELSE
    IF nullif(trim(p_payload->>'tenant_full_name'), '') IS NULL THEN
      RAISE EXCEPTION 'tenant name required';
    END IF;
    INSERT INTO public.tenants (
      manager_id, broker_id, full_name, tenant_type, company_number, id_number, phone, email, status, property_id, unit_id
    ) VALUES (
      v_uid,
      v_uid,
      trim(p_payload->>'tenant_full_name'),
      (CASE WHEN nullif(p_payload->>'company_number', '') IS NULL THEN 'individual' ELSE 'company' END)::public.tenant_type,
      nullif(p_payload->>'company_number', ''),
      nullif(p_payload->>'id_number', ''),
      nullif(p_payload->>'phone', ''),
      nullif(p_payload->>'email', ''),
      'active'::public.tenant_status,
      v_property_id,
      v_unit_id
    )
    RETURNING id INTO v_tenant_id;
  END IF;

  IF v_previous_lease_id IS NOT NULL THEN
    SELECT * INTO v_prev FROM public.leases WHERE id = v_previous_lease_id FOR UPDATE;
    IF NOT FOUND OR v_prev.unit_id IS DISTINCT FROM v_unit_id THEN
      RAISE EXCEPTION 'previous lease not permitted';
    END IF;
    IF v_prev.manager_id IS DISTINCT FROM v_uid AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'previous lease not permitted';
    END IF;
  END IF;

  IF v_operation IN ('tenant_replacement', 'replace_lease', 'agreed_end') THEN
    IF NOT v_agreed_ok OR v_agreed_end IS NULL THEN
      RAISE EXCEPTION 'agreed end approval required';
    END IF;
  END IF;

  IF v_start < v_today AND v_operation <> 'update' AND NOT v_retro_ok THEN
    RAISE EXCEPTION 'retroactive approval required';
  END IF;

  IF v_future AND v_start <= v_today THEN
    RAISE EXCEPTION 'future lease must start after today';
  END IF;

  SELECT count(*) INTO v_overlap
  FROM public.leases l
  WHERE l.unit_id = v_unit_id
    AND (v_previous_lease_id IS NULL OR l.id <> v_previous_lease_id)
    AND (v_lease_id IS NULL OR l.id <> v_lease_id)
    AND l.start_date <= coalesce(v_end, 'infinity'::date)
    AND coalesce(l.end_date, 'infinity'::date) >= v_start
    AND (
      (NOT v_future AND l.is_active = true)
      OR (
        v_future
        AND l.is_active = false
        AND l.start_date > v_today
        AND coalesce(l.termination_reason, '') NOT IN ('correction', 'future_cancellation')
      )
    );
  IF v_overlap > 0 AND NOT v_future THEN
    RAISE EXCEPTION 'overlapping active lease';
  END IF;
  IF v_overlap > 0 AND v_future THEN
    RAISE EXCEPTION 'overlapping future lease';
  END IF;

  IF v_previous_lease_id IS NOT NULL AND NOT v_future AND v_operation <> 'update' THEN
    UPDATE public.leases
    SET is_active = false,
        terminated_date = v_agreed_end,
        end_date = v_agreed_end,
        termination_reason = v_operation,
        updated_at = now()
    WHERE id = v_previous_lease_id;
  END IF;

  IF v_operation = 'update' AND v_lease_id IS NOT NULL THEN
    UPDATE public.leases
    SET start_date = coalesce(start_date, v_start),
        end_date = coalesce(end_date, v_end),
        monthly_rent = coalesce(monthly_rent, v_rent),
        deposit = coalesce(deposit, v_deposit),
        include_vat = coalesce(include_vat, v_include_vat),
        vat_rate = coalesce(vat_rate, v_vat_rate),
        monthly_rent_amount_basis = CASE
          WHEN monthly_rent_amount_basis = 'unknown' THEN v_basis::public.finance_rent_amount_basis
          ELSE monthly_rent_amount_basis
        END,
        updated_at = now()
    WHERE id = v_lease_id
      AND unit_id = v_unit_id
      AND (manager_id = v_uid OR public.is_admin());
    IF NOT FOUND THEN
      RAISE EXCEPTION 'lease update not permitted';
    END IF;
    v_new_lease_id := v_lease_id;
  ELSE
    INSERT INTO public.leases (
      manager_id, property_id, unit_id, tenant_id, start_date, end_date,
      monthly_rent, deposit, include_vat, vat_rate, monthly_rent_amount_basis, is_active
    ) VALUES (
      v_uid, v_property_id, v_unit_id, v_tenant_id, v_start, v_end,
      v_rent, v_deposit, coalesce(v_include_vat, true), coalesce(v_vat_rate, 18),
      v_basis::public.finance_rent_amount_basis, NOT v_future
    )
    RETURNING id INTO v_new_lease_id;
  END IF;

  IF NOT v_future THEN
    UPDATE public.property_units
    SET tenant_id = v_tenant_id,
        unit_status = 'occupied',
        monthly_rent = v_rent,
        updated_at = now()
    WHERE id = v_unit_id;
  END IF;

  IF p_payload ? 'contract_fields'
     AND jsonb_typeof(p_payload->'contract_fields') = 'object'
     AND p_payload->'contract_fields' <> '{}'::jsonb THEN
    IF to_regprocedure('public.apply_lease_contract_fields(uuid,jsonb)') IS NULL THEN
      RAISE EXCEPTION 'apply_lease_contract_fields is not available';
    END IF;
    PERFORM public.apply_lease_contract_fields(v_new_lease_id, p_payload->'contract_fields');
  END IF;

  v_before := coalesce(p_payload->'before_state', '{}'::jsonb)
    || jsonb_build_object(
      'previousEndDate', v_prev.end_date,
      'previousTerminatedDate', v_prev.terminated_date,
      'previousTerminationReason', v_prev.termination_reason,
      'previousLeaseActive', v_prev.is_active
    );

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key,
    document_ref, linked_documents, effective_date, actor_user_id, approved_by_user_id,
    reason, notes, before_state, after_state
  ) VALUES (
    v_uid, v_property_id, v_unit_id, v_new_lease_id, v_tenant_id,
    v_previous_lease_id, v_prev.tenant_id, v_operation, v_key,
    nullif(p_payload->>'document_ref', ''),
    coalesce(p_payload->'linked_documents', '[]'::jsonb),
    v_effective, v_uid, v_uid,
    nullif(p_payload->>'reason', ''),
    nullif(p_payload->>'notes', ''),
    v_before,
    p_payload->'after_state'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'replayed', false,
    'lease_id', v_new_lease_id,
    'tenant_id', v_tenant_id,
    'unit_id', v_unit_id
  );
EXCEPTION
  WHEN unique_violation THEN
    SELECT * INTO v_existing
    FROM public.lease_rental_history
    WHERE manager_id = v_uid AND idempotency_key = v_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', true,
        'replayed', true,
        'lease_id', v_existing.lease_id,
        'tenant_id', v_existing.tenant_id,
        'unit_id', v_existing.unit_id,
        'history_id', v_existing.id
      );
    END IF;
    RAISE;
END;
$$;

CREATE OR REPLACE FUNCTION public.correct_lease_import_atomic(p_history_id uuid, p_reason text, p_approved boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.lease_rental_history%ROWTYPE;
  v_new_key text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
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
  IF NOT coalesce(p_approved, false) THEN
    RAISE EXCEPTION 'correction approval required';
  END IF;
  IF nullif(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'correction reason required';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'lease_rental_history is not available';
  END IF;

  SELECT * INTO v_row
  FROM public.lease_rental_history
  WHERE id = p_history_id AND (manager_id = v_uid OR public.is_admin())
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'history not permitted';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext('correct:' || v_row.id::text));
  PERFORM 1 FROM public.property_units WHERE id = v_row.unit_id FOR UPDATE;

  v_new_key := 'correct:' || v_row.id::text;
  IF EXISTS (
    SELECT 1 FROM public.lease_rental_history
    WHERE manager_id = v_row.manager_id AND idempotency_key = v_new_key
  ) THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true);
  END IF;

  IF v_row.operation IN ('tenant_replacement', 'replace_lease') AND v_row.previous_lease_id IS NOT NULL THEN
    UPDATE public.leases
    SET is_active = true,
        end_date = coalesce((v_row.before_state->>'previousEndDate')::date, end_date),
        terminated_date = (v_row.before_state->>'previousTerminatedDate')::date,
        termination_reason = v_row.before_state->>'previousTerminationReason',
        updated_at = now()
    WHERE id = v_row.previous_lease_id;

    UPDATE public.leases
    SET is_active = false,
        termination_reason = 'correction',
        updated_at = now()
    WHERE id = v_row.lease_id;

    UPDATE public.property_units
    SET tenant_id = v_row.previous_tenant_id,
        unit_status = CASE WHEN v_row.previous_tenant_id IS NULL THEN 'available' ELSE 'occupied' END,
        updated_at = now()
    WHERE id = v_row.unit_id;
  ELSIF v_row.operation IN ('new_lease', 'future_lease') THEN
    UPDATE public.leases
    SET is_active = false,
        termination_reason = 'correction',
        updated_at = now()
    WHERE id = v_row.lease_id;

    IF v_row.operation = 'new_lease' THEN
      UPDATE public.property_units
      SET tenant_id = NULL,
          unit_status = 'available',
          updated_at = now()
      WHERE id = v_row.unit_id AND tenant_id = v_row.tenant_id;
    END IF;
  END IF;

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key,
    document_ref, linked_documents, effective_date, actor_user_id, approved_by_user_id,
    reason, notes, before_state, after_state
  ) VALUES (
    v_row.manager_id, v_row.property_id, v_row.unit_id, v_row.lease_id, v_row.tenant_id,
    v_row.previous_lease_id, v_row.previous_tenant_id, 'correction', v_new_key,
    v_row.document_ref, v_row.linked_documents, (now() AT TIME ZONE 'Asia/Jerusalem')::date,
    v_uid, v_uid, p_reason, 'correction of ' || v_row.id::text,
    v_row.after_state, v_row.before_state
  );

  RETURN jsonb_build_object('ok', true, 'replayed', false);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_due_future_lease_atomic(p_lease_id uuid, p_approved boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_lease public.leases%ROWTYPE;
  v_prev public.leases%ROWTYPE;
  v_key text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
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
  IF NOT coalesce(p_approved, false) THEN
    RAISE EXCEPTION 'activation approval required';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'lease_rental_history is not available';
  END IF;

  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id FOR UPDATE;
  IF NOT FOUND OR (v_lease.manager_id IS DISTINCT FROM v_uid AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'lease not permitted';
  END IF;
  IF v_lease.start_date > v_today THEN
    RAISE EXCEPTION 'future lease not yet effective';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext('activate:' || v_lease.id::text));
  PERFORM 1 FROM public.property_units WHERE id = v_lease.unit_id FOR UPDATE;

  v_key := 'activate:' || v_lease.id::text;
  IF EXISTS (SELECT 1 FROM public.lease_rental_history WHERE manager_id = v_lease.manager_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true, 'lease_id', v_lease.id);
  END IF;

  SELECT * INTO v_prev
  FROM public.leases
  WHERE unit_id = v_lease.unit_id
    AND is_active = true
    AND id <> v_lease.id
  ORDER BY start_date DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_prev.end_date IS NOT NULL AND v_prev.end_date >= v_lease.start_date THEN
      RAISE EXCEPTION 'previous lease still overlaps';
    END IF;
    UPDATE public.leases
    SET is_active = false,
        terminated_date = coalesce(terminated_date, v_prev.end_date),
        updated_at = now()
    WHERE id = v_prev.id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.property_units WHERE id = v_lease.unit_id AND property_id = v_lease.property_id
  ) THEN
    RAISE EXCEPTION 'unit no longer valid';
  END IF;

  UPDATE public.leases SET is_active = true, updated_at = now() WHERE id = v_lease.id;
  UPDATE public.property_units
  SET tenant_id = v_lease.tenant_id,
      unit_status = 'occupied',
      monthly_rent = v_lease.monthly_rent,
      updated_at = now()
  WHERE id = v_lease.unit_id;

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key,
    effective_date, actor_user_id, approved_by_user_id, reason, before_state, after_state
  ) VALUES (
    v_lease.manager_id, v_lease.property_id, v_lease.unit_id, v_lease.id, v_lease.tenant_id,
    v_prev.id, v_prev.tenant_id, 'future_activation', v_key,
    v_lease.start_date, v_uid, v_uid, 'future_activation',
    jsonb_build_object('previousLeaseId', v_prev.id, 'previousTenantId', v_prev.tenant_id),
    jsonb_build_object('leaseId', v_lease.id, 'tenantId', v_lease.tenant_id)
  );

  RETURN jsonb_build_object('ok', true, 'replayed', false, 'lease_id', v_lease.id);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true, 'lease_id', p_lease_id);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_lease_import_atomic(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.correct_lease_import_atomic(uuid, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.activate_due_future_lease_atomic(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_lease_import_atomic(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.correct_lease_import_atomic(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_due_future_lease_atomic(uuid, boolean) TO authenticated;
