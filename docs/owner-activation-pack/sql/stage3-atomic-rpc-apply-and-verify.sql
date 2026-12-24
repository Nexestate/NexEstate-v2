-- STAGE 3 APPLY+VERIFY — single transaction with stop conditions
-- Target: ynpdtbgmbunntckqmcaf only.
-- Requires Stage 2. Does not record the migration. Record separately after reviewing the result.
-- Persist gate stays OFF. If any assertion fails, the whole transaction rolls back.

BEGIN;

DO $$
BEGIN
  IF NOT exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000') THEN
    RAISE EXCEPTION 'stage 3 preflight failed: stage2_recorded';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'stage 3 preflight failed: history table missing';
  END IF;
  IF to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'stage 3 preflight failed: apply rpc already exists';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'stage 3 preflight failed: business counts changed';
  END IF;
END;
$$;

-- STAGE 3 APPLY — atomic persist RPCs — single atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only. Requires stage 2 applied.
-- Creates a server persist gate that stays OFF. Does not enable VITE_ENABLE_AI_LEASE_PERSIST.
-- Each operation has its own path. Missing values never overwrite. VAT is never invented as 18%.
-- Business before/after snapshots are built on the server.


CREATE TABLE IF NOT EXISTS public.lease_persist_runtime (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  writes_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.lease_persist_runtime (singleton, writes_enabled)
VALUES (true, false)
ON CONFLICT (singleton) DO NOTHING;

ALTER TABLE public.lease_persist_runtime ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lease_persist_runtime_select_authenticated ON public.lease_persist_runtime;
CREATE POLICY lease_persist_runtime_select_authenticated ON public.lease_persist_runtime
  FOR SELECT TO authenticated
  USING (true);

REVOKE ALL ON public.lease_persist_runtime FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lease_persist_runtime TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.lease_persist_runtime FROM authenticated, anon, PUBLIC;

CREATE OR REPLACE FUNCTION public.lease_persist_writes_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce((SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton), false);
$$;

REVOKE ALL ON FUNCTION public.lease_persist_writes_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lease_persist_writes_enabled() TO authenticated;

CREATE OR REPLACE FUNCTION public.lease_persist_assert_actor()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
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
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_can_manage_property(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.owns_property(p_property_id)
      OR public.has_property_share(p_property_id, 'edit')
      OR public.is_admin();
$$;

CREATE OR REPLACE FUNCTION public.lease_import_lock_unit(p_unit_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(872314, hashtext(p_unit_id::text));
  PERFORM 1 FROM public.property_units WHERE id = p_unit_id FOR UPDATE;
END;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_payload_hash(p_payload jsonb)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT md5(coalesce((p_payload - 'before_state' - 'after_state' - 'approved_by_user_id')::text, ''));
$$;

CREATE OR REPLACE FUNCTION public.lease_import_lease_snapshot(p_lease_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', l.id,
    'tenant_id', l.tenant_id,
    'property_id', l.property_id,
    'unit_id', l.unit_id,
    'manager_id', l.manager_id,
    'start_date', l.start_date,
    'end_date', l.end_date,
    'monthly_rent', l.monthly_rent,
    'deposit', l.deposit,
    'include_vat', l.include_vat,
    'vat_rate', l.vat_rate,
    'monthly_rent_amount_basis', l.monthly_rent_amount_basis,
    'is_active', l.is_active,
    'terminated_date', l.terminated_date,
    'termination_reason', l.termination_reason,
    'payment_frequency', l.payment_frequency,
    'payment_day', l.payment_day,
    'index_linked', l.index_linked,
    'index_base', l.index_base,
    'rent_increase_type', l.rent_increase_type,
    'rent_increase_value', l.rent_increase_value,
    'rent_increase_frequency', l.rent_increase_frequency,
    'security_deposit_type', l.security_deposit_type,
    'security_deposit_amount', l.security_deposit_amount,
    'security_deposit_details', l.security_deposit_details,
    'security_check_amount', l.security_check_amount,
    'security_check_details', l.security_check_details,
    'special_terms', l.special_terms,
    'notice_period_days', l.notice_period_days,
    'terms', l.terms,
    'documents', l.documents,
    'notes', l.notes
  )
  FROM public.leases l
  WHERE l.id = p_lease_id;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_unit_snapshot(p_unit_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', u.id,
    'property_id', u.property_id,
    'tenant_id', u.tenant_id,
    'unit_status', u.unit_status,
    'monthly_rent', u.monthly_rent
  )
  FROM public.property_units u
  WHERE u.id = p_unit_id;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_tenant_snapshot(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', t.id,
    'manager_id', t.manager_id,
    'full_name', t.full_name,
    'status', t.status,
    'property_id', t.property_id,
    'unit_id', t.unit_id
  )
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_business_snapshot(
  p_lease_id uuid,
  p_unit_id uuid,
  p_tenant_id uuid,
  p_previous_lease_id uuid,
  p_document_ref text,
  p_linked_documents jsonb
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'lease', public.lease_import_lease_snapshot(p_lease_id),
    'previous_lease', public.lease_import_lease_snapshot(p_previous_lease_id),
    'unit', public.lease_import_unit_snapshot(p_unit_id),
    'tenant', public.lease_import_tenant_snapshot(p_tenant_id),
    'previous_tenant', public.lease_import_tenant_snapshot(
      (SELECT tenant_id FROM public.leases WHERE id = p_previous_lease_id)
    ),
    'document_ref', p_document_ref,
    'linked_documents', coalesce(p_linked_documents, '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.lease_import_refresh_unit_occupancy(p_unit_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_lease public.leases%ROWTYPE;
BEGIN
  SELECT * INTO v_lease
  FROM public.leases l
  WHERE l.unit_id = p_unit_id
    AND l.is_active = true
    AND l.start_date <= v_today
    AND (l.end_date IS NULL OR l.end_date >= v_today)
    AND (l.terminated_date IS NULL OR l.terminated_date >= v_today)
    AND coalesce(l.termination_reason, '') NOT IN ('correction', 'future_cancellation', 'cancel_future_lease')
  ORDER BY l.start_date DESC, l.id
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.property_units
    SET tenant_id = v_lease.tenant_id,
        unit_status = 'occupied',
        monthly_rent = v_lease.monthly_rent,
        updated_at = now()
    WHERE id = p_unit_id;
  ELSE
    UPDATE public.property_units
    SET tenant_id = NULL,
        unit_status = 'available',
        updated_at = now()
    WHERE id = p_unit_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.lease_import_restore_lease_from_snapshot(p_lease_id uuid, p_lease jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_lease IS NULL OR jsonb_typeof(p_lease) <> 'object' THEN
    RAISE EXCEPTION 'lease snapshot missing';
  END IF;
  UPDATE public.leases
  SET tenant_id = coalesce((p_lease->>'tenant_id')::uuid, tenant_id),
      start_date = coalesce((p_lease->>'start_date')::date, start_date),
      end_date = (p_lease->>'end_date')::date,
      monthly_rent = coalesce((p_lease->>'monthly_rent')::numeric, monthly_rent),
      deposit = (p_lease->>'deposit')::numeric,
      include_vat = CASE WHEN p_lease ? 'include_vat' THEN (p_lease->>'include_vat')::boolean ELSE include_vat END,
      vat_rate = (p_lease->>'vat_rate')::numeric,
      monthly_rent_amount_basis = coalesce((p_lease->>'monthly_rent_amount_basis')::public.finance_rent_amount_basis, monthly_rent_amount_basis),
      is_active = CASE WHEN p_lease ? 'is_active' THEN (p_lease->>'is_active')::boolean ELSE is_active END,
      terminated_date = (p_lease->>'terminated_date')::date,
      termination_reason = p_lease->>'termination_reason',
      payment_frequency = p_lease->>'payment_frequency',
      payment_day = (p_lease->>'payment_day')::integer,
      index_linked = CASE WHEN p_lease ? 'index_linked' THEN (p_lease->>'index_linked')::boolean ELSE index_linked END,
      index_base = (p_lease->>'index_base')::numeric,
      rent_increase_type = p_lease->>'rent_increase_type',
      rent_increase_value = (p_lease->>'rent_increase_value')::numeric,
      rent_increase_frequency = p_lease->>'rent_increase_frequency',
      security_deposit_type = p_lease->>'security_deposit_type',
      security_deposit_amount = (p_lease->>'security_deposit_amount')::numeric,
      security_deposit_details = p_lease->>'security_deposit_details',
      security_check_amount = (p_lease->>'security_check_amount')::numeric,
      security_check_details = p_lease->>'security_check_details',
      special_terms = p_lease->>'special_terms',
      notice_period_days = (p_lease->>'notice_period_days')::integer,
      terms = coalesce(p_lease->'terms', terms),
      documents = coalesce(p_lease->'documents', documents),
      notes = p_lease->>'notes',
      updated_at = now()
  WHERE id = p_lease_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease correction not permitted';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_lease_import_atomic(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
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
  v_rent numeric := CASE WHEN p_payload ? 'monthly_rent' AND nullif(p_payload->>'monthly_rent', '') IS NOT NULL THEN (p_payload->>'monthly_rent')::numeric ELSE NULL END;
  v_deposit numeric := CASE WHEN p_payload ? 'deposit' AND nullif(p_payload->>'deposit', '') IS NOT NULL THEN (p_payload->>'deposit')::numeric ELSE NULL END;
  v_include_vat boolean := CASE WHEN p_payload ? 'include_vat' AND p_payload->'include_vat' <> 'null'::jsonb THEN (p_payload->>'include_vat')::boolean ELSE NULL END;
  v_vat_rate numeric := CASE WHEN p_payload ? 'vat_rate' AND nullif(p_payload->>'vat_rate', '') IS NOT NULL THEN (p_payload->>'vat_rate')::numeric ELSE NULL END;
  v_basis_raw text := nullif(p_payload->>'monthly_rent_amount_basis', '');
  v_basis text := CASE WHEN v_basis_raw IN ('net', 'gross', 'unknown') THEN v_basis_raw WHEN v_basis_raw = 'exempt' THEN 'unknown' ELSE 'unknown' END;
  v_exempt boolean := v_basis_raw = 'exempt' OR (p_payload ? 'include_vat' AND v_include_vat IS FALSE AND v_vat_rate IS NULL);
  v_future boolean := v_operation = 'future_lease';
  v_agreed_ok boolean := coalesce((p_payload->>'agreed_end_approved')::boolean, false);
  v_retro_ok boolean := coalesce((p_payload->>'retroactive_approved')::boolean, false);
  v_fields_approved boolean := coalesce((p_payload->>'fields_approved')::boolean, false);
  v_hash text;
  v_unit public.property_units%ROWTYPE;
  v_prev public.leases%ROWTYPE;
  v_current public.leases%ROWTYPE;
  v_existing public.lease_rental_history%ROWTYPE;
  v_new_lease_id uuid;
  v_overlap int;
  v_before jsonb;
  v_after jsonb;
  v_updates_existing boolean;
  v_creates_lease boolean;
  v_ends_previous boolean;
  v_occupies_now boolean;
  v_contract jsonb;
BEGIN
  v_uid := public.lease_persist_assert_actor();
  IF v_key IS NULL OR v_operation IS NULL OR v_property_id IS NULL OR v_unit_id IS NULL THEN
    RAISE EXCEPTION 'missing required persist fields';
  END IF;
  IF v_operation NOT IN (
    'new_lease', 'update', 'tenant_replacement', 'future_lease', 'replace_lease',
    'lease_extension', 'import_annex', 'agreed_end'
  ) THEN
    RAISE EXCEPTION 'invalid persist operation';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'lease_rental_history is not available';
  END IF;
  IF NOT public.lease_import_can_manage_property(v_property_id) THEN
    RAISE EXCEPTION 'property not permitted';
  END IF;

  v_updates_existing := v_operation IN ('update', 'lease_extension', 'import_annex', 'agreed_end');
  v_creates_lease := v_operation IN ('new_lease', 'tenant_replacement', 'replace_lease', 'future_lease');
  v_ends_previous := v_operation IN ('tenant_replacement', 'replace_lease');
  v_occupies_now := v_operation IN ('new_lease', 'tenant_replacement', 'replace_lease');

  PERFORM public.lease_import_lock_unit(v_unit_id);
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext(v_key));
  v_hash := public.lease_import_payload_hash(p_payload);

  SELECT * INTO v_existing
  FROM public.lease_rental_history
  WHERE manager_id = v_uid AND idempotency_key = v_key;
  IF FOUND THEN
    IF v_existing.payload_hash IS NOT NULL AND v_existing.payload_hash IS DISTINCT FROM v_hash THEN
      RAISE EXCEPTION 'idempotency key reused with a different payload';
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'replayed', true,
      'lease_id', v_existing.lease_id,
      'tenant_id', v_existing.tenant_id,
      'unit_id', v_existing.unit_id,
      'history_id', v_existing.id
    );
  END IF;

  SELECT * INTO v_unit FROM public.property_units WHERE id = v_unit_id;
  IF NOT FOUND OR v_unit.property_id IS DISTINCT FROM v_property_id THEN
    RAISE EXCEPTION 'unit not in property';
  END IF;

  IF v_updates_existing THEN
    IF v_lease_id IS NULL THEN
      RAISE EXCEPTION 'existing lease id required';
    END IF;
    SELECT * INTO v_current FROM public.leases WHERE id = v_lease_id FOR UPDATE;
    IF NOT FOUND OR v_current.unit_id IS DISTINCT FROM v_unit_id
       OR v_current.property_id IS DISTINCT FROM v_property_id
       OR NOT public.lease_import_can_manage_property(v_current.property_id) THEN
      RAISE EXCEPTION 'lease update not permitted';
    END IF;
    IF v_tenant_id IS NOT NULL AND v_tenant_id IS DISTINCT FROM v_current.tenant_id THEN
      RAISE EXCEPTION 'tenant reassignment requires an approved replacement operation';
    END IF;
    v_tenant_id := v_current.tenant_id;
    IF v_operation <> 'agreed_end' AND NOT v_fields_approved THEN
      RAISE EXCEPTION 'approved field update required';
    END IF;
  END IF;

  IF v_creates_lease THEN
    IF v_start IS NULL OR v_rent IS NULL THEN
      RAISE EXCEPTION 'missing start date or monthly rent';
    END IF;
    IF v_rent < 0 THEN
      RAISE EXCEPTION 'monthly rent cannot be negative';
    END IF;
  END IF;

  IF v_operation = 'agreed_end' THEN
    IF NOT v_agreed_ok OR v_agreed_end IS NULL THEN
      RAISE EXCEPTION 'agreed end approval required';
    END IF;
  END IF;

  IF v_ends_previous THEN
    IF v_previous_lease_id IS NULL THEN
      RAISE EXCEPTION 'previous lease required';
    END IF;
    IF NOT v_agreed_ok OR v_agreed_end IS NULL THEN
      RAISE EXCEPTION 'agreed end approval required';
    END IF;
  END IF;

  IF v_previous_lease_id IS NOT NULL THEN
    SELECT * INTO v_prev FROM public.leases WHERE id = v_previous_lease_id FOR UPDATE;
    IF NOT FOUND OR v_prev.unit_id IS DISTINCT FROM v_unit_id THEN
      RAISE EXCEPTION 'previous lease not permitted';
    END IF;
    IF v_prev.property_id IS DISTINCT FROM v_property_id
       OR NOT public.lease_import_can_manage_property(v_prev.property_id) THEN
      RAISE EXCEPTION 'previous lease not permitted';
    END IF;
  END IF;

  IF v_creates_lease THEN
    IF v_tenant_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.tenants t
        WHERE t.id = v_tenant_id
          AND (
            t.manager_id = v_uid OR t.broker_id = v_uid OR public.is_admin()
            OR t.property_id = v_property_id
          )
      ) THEN
        RAISE EXCEPTION 'tenant not permitted';
      END IF;
    ELSE
      IF v_updates_existing THEN
        RAISE EXCEPTION 'existing tenant required';
      END IF;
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
        CASE WHEN v_future THEN NULL ELSE v_unit_id END
      )
      RETURNING id INTO v_tenant_id;
    END IF;
  END IF;

  IF v_operation = 'tenant_replacement' AND v_prev.tenant_id IS NOT DISTINCT FROM v_tenant_id THEN
    RAISE EXCEPTION 'tenant replacement requires a different tenant';
  END IF;

  IF v_creates_lease AND v_start IS NOT NULL AND v_start < v_today AND NOT v_retro_ok THEN
    RAISE EXCEPTION 'retroactive approval required';
  END IF;
  IF v_updates_existing AND v_start IS NOT NULL AND v_current.start_date IS DISTINCT FROM v_start AND v_start < v_today AND NOT v_retro_ok THEN
    RAISE EXCEPTION 'retroactive approval required';
  END IF;

  IF v_operation = 'future_lease' AND (v_start IS NULL OR v_start <= v_today) THEN
    RAISE EXCEPTION 'future lease must start after today';
  END IF;
  IF v_future AND v_operation <> 'future_lease' AND v_start IS NOT NULL AND v_start <= v_today THEN
    RAISE EXCEPTION 'future lease must start after today';
  END IF;

  IF v_creates_lease OR v_operation IN ('update', 'lease_extension', 'import_annex') THEN
    SELECT count(*) INTO v_overlap
    FROM public.leases l
    WHERE l.unit_id = v_unit_id
      AND (v_lease_id IS NULL OR l.id <> v_lease_id)
      AND (NOT v_ends_previous OR v_previous_lease_id IS NULL OR l.id <> v_previous_lease_id)
      AND coalesce(l.termination_reason, '') NOT IN ('correction', 'future_cancellation', 'cancel_future_lease')
      AND l.start_date <= coalesce(CASE WHEN v_updates_existing THEN coalesce(v_end, v_current.end_date) ELSE v_end END, 'infinity'::date)
      AND coalesce(l.end_date, 'infinity'::date) >= coalesce(CASE WHEN v_updates_existing THEN coalesce(v_start, v_current.start_date) ELSE v_start END, l.start_date)
      AND (
        (v_operation = 'future_lease' AND l.is_active = false AND l.terminated_date IS NULL AND l.start_date > v_today)
        OR (v_operation <> 'future_lease' AND (
          l.is_active = true
          OR (l.is_active = false AND l.terminated_date IS NULL AND l.start_date > v_today)
        ))
      );
    IF v_ends_previous AND v_prev.id IS NOT NULL THEN
      SELECT v_overlap + count(*) INTO v_overlap
      FROM public.leases l
      WHERE l.id = v_prev.id
        AND l.start_date <= coalesce(v_end, 'infinity'::date)
        AND coalesce(v_agreed_end, l.end_date, 'infinity'::date) >= v_start;
    END IF;
    IF v_overlap > 0 AND v_operation = 'future_lease' THEN
      RAISE EXCEPTION 'overlapping future lease';
    END IF;
    IF v_overlap > 0 AND v_operation <> 'future_lease' THEN
      RAISE EXCEPTION 'overlapping active lease';
    END IF;
  END IF;

  v_before := public.lease_import_business_snapshot(
    coalesce(v_lease_id, v_previous_lease_id),
    v_unit_id,
    coalesce(v_current.tenant_id, v_prev.tenant_id, v_unit.tenant_id),
    v_previous_lease_id,
    nullif(p_payload->>'document_ref', ''),
    coalesce(p_payload->'linked_documents', '[]'::jsonb)
  );

  IF v_ends_previous THEN
    UPDATE public.leases
    SET is_active = false,
        terminated_date = v_agreed_end,
        end_date = v_agreed_end,
        termination_reason = v_operation,
        updated_at = now()
    WHERE id = v_previous_lease_id;
  END IF;

  IF v_operation = 'agreed_end' THEN
    UPDATE public.leases
    SET is_active = false,
        terminated_date = v_agreed_end,
        end_date = v_agreed_end,
        termination_reason = 'agreed_end',
        updated_at = now()
    WHERE id = v_lease_id;
    v_new_lease_id := v_lease_id;
  ELSIF v_updates_existing THEN
    UPDATE public.leases
    SET start_date = CASE WHEN v_fields_approved AND v_start IS NOT NULL THEN v_start ELSE start_date END,
        end_date = CASE
          WHEN v_operation = 'lease_extension' AND v_end IS NULL THEN end_date
          WHEN v_fields_approved AND p_payload ? 'end_date' THEN v_end
          ELSE end_date
        END,
        monthly_rent = CASE WHEN v_fields_approved AND v_rent IS NOT NULL THEN v_rent ELSE monthly_rent END,
        deposit = CASE WHEN v_fields_approved AND p_payload ? 'deposit' THEN v_deposit ELSE deposit END,
        include_vat = CASE WHEN v_fields_approved AND p_payload ? 'include_vat' THEN v_include_vat ELSE include_vat END,
        vat_rate = CASE WHEN v_fields_approved AND p_payload ? 'vat_rate' THEN v_vat_rate ELSE vat_rate END,
        monthly_rent_amount_basis = CASE
          WHEN v_fields_approved AND v_basis_raw IN ('net', 'gross', 'unknown') THEN v_basis::public.finance_rent_amount_basis
          ELSE monthly_rent_amount_basis
        END,
        terms = CASE
          WHEN v_exempt THEN coalesce(terms, '{}'::jsonb) || jsonb_build_object('vat_treatment', 'exempt')
          ELSE terms
        END,
        updated_at = now()
    WHERE id = v_lease_id;
    IF v_operation = 'lease_extension' AND v_end IS NULL THEN
      RAISE EXCEPTION 'lease extension requires an approved end date';
    END IF;
    v_new_lease_id := v_lease_id;
  ELSE
    v_contract := coalesce(p_payload->'contract_fields', '{}'::jsonb);
    INSERT INTO public.leases (
      manager_id, property_id, unit_id, tenant_id, start_date, end_date,
      monthly_rent, deposit, include_vat, vat_rate, monthly_rent_amount_basis, is_active, terms
    ) VALUES (
      v_uid, v_property_id, v_unit_id, v_tenant_id, v_start, v_end,
      v_rent, v_deposit, v_include_vat, v_vat_rate,
      v_basis::public.finance_rent_amount_basis,
      NOT (v_operation = 'future_lease' OR v_future),
      CASE WHEN v_exempt THEN jsonb_build_object('vat_treatment', 'exempt') ELSE '{}'::jsonb END
    )
    RETURNING id INTO v_new_lease_id;
  END IF;

  IF p_payload ? 'contract_fields'
     AND jsonb_typeof(p_payload->'contract_fields') = 'object'
     AND p_payload->'contract_fields' <> '{}'::jsonb
     AND v_operation <> 'agreed_end' THEN
    IF to_regprocedure('public.apply_lease_contract_fields(uuid,jsonb)') IS NULL THEN
      RAISE EXCEPTION 'apply_lease_contract_fields is not available';
    END IF;
    PERFORM public.apply_lease_contract_fields(
      v_new_lease_id,
      p_payload->'contract_fields' || jsonb_build_object(
        'fields_approved', v_fields_approved OR v_creates_lease
      )
    );
  END IF;

  IF v_occupies_now OR v_updates_existing THEN
    PERFORM public.lease_import_refresh_unit_occupancy(v_unit_id);
  END IF;

  v_after := public.lease_import_business_snapshot(
    v_new_lease_id,
    v_unit_id,
    v_tenant_id,
    v_previous_lease_id,
    nullif(p_payload->>'document_ref', ''),
    coalesce(p_payload->'linked_documents', '[]'::jsonb)
  );

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key, payload_hash,
    document_ref, linked_documents, effective_date, actor_user_id, approved_by_user_id,
    reason, notes, before_state, after_state
  ) VALUES (
    v_uid, v_property_id, v_unit_id, v_new_lease_id, v_tenant_id,
    v_previous_lease_id, v_prev.tenant_id, v_operation, v_key, v_hash,
    nullif(p_payload->>'document_ref', ''),
    coalesce(p_payload->'linked_documents', '[]'::jsonb),
    v_effective, v_uid, v_uid,
    nullif(p_payload->>'reason', ''),
    nullif(p_payload->>'notes', ''),
    v_before,
    v_after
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
    IF FOUND AND (v_existing.payload_hash IS NULL OR v_existing.payload_hash = v_hash) THEN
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
  v_uid uuid;
  v_row public.lease_rental_history%ROWTYPE;
  v_new_key text;
  v_later int;
  v_current_lease jsonb;
  v_current_unit jsonb;
  v_changed boolean := false;
  v_other_active int;
BEGIN
  v_uid := public.lease_persist_assert_actor();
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
  WHERE id = p_history_id
    AND (
      manager_id = v_uid
      OR public.is_admin()
      OR (property_id IS NOT NULL AND public.lease_import_can_manage_property(property_id))
    );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'history not permitted';
  END IF;
  IF v_row.unit_id IS NULL THEN
    RAISE EXCEPTION 'history unit missing';
  END IF;

  PERFORM public.lease_import_lock_unit(v_row.unit_id);
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext('correct:' || v_row.id::text));

  SELECT * INTO v_row
  FROM public.lease_rental_history
  WHERE id = p_history_id
    AND (
      manager_id = v_uid
      OR public.is_admin()
      OR (property_id IS NOT NULL AND public.lease_import_can_manage_property(property_id))
    )
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'history not permitted';
  END IF;

  v_new_key := 'correct:' || v_row.id::text;
  IF EXISTS (
    SELECT 1 FROM public.lease_rental_history
    WHERE manager_id = v_row.manager_id AND idempotency_key = v_new_key
  ) THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true);
  END IF;

  SELECT count(*) INTO v_later
  FROM public.lease_rental_history h
  WHERE h.manager_id = v_row.manager_id
    AND h.id <> v_row.id
    AND h.executed_at > v_row.executed_at
    AND h.operation <> 'correction'
    AND (
      h.unit_id = v_row.unit_id
      OR h.lease_id = v_row.lease_id
      OR h.previous_lease_id = v_row.lease_id
      OR h.lease_id = v_row.previous_lease_id
    );
  IF v_later > 0 THEN
    RAISE EXCEPTION 'later business operations exist on this lease or unit';
  END IF;

  v_current_lease := public.lease_import_lease_snapshot(v_row.lease_id);
  v_current_unit := public.lease_import_unit_snapshot(v_row.unit_id);
  IF v_row.after_state ? 'lease'
     AND v_row.after_state->'lease' IS NOT NULL
     AND v_current_lease IS DISTINCT FROM v_row.after_state->'lease' THEN
    RAISE EXCEPTION 'current lease state no longer matches the saved operation';
  END IF;
  IF v_row.after_state ? 'unit'
     AND v_row.after_state->'unit' IS NOT NULL
     AND v_current_unit IS DISTINCT FROM v_row.after_state->'unit' THEN
    RAISE EXCEPTION 'current unit state no longer matches the saved operation';
  END IF;
  IF v_row.previous_lease_id IS NOT NULL
     AND v_row.after_state ? 'previous_lease'
     AND v_row.after_state->'previous_lease' IS NOT NULL
     AND public.lease_import_lease_snapshot(v_row.previous_lease_id) IS DISTINCT FROM v_row.after_state->'previous_lease' THEN
    RAISE EXCEPTION 'current previous lease state no longer matches the saved operation';
  END IF;

  IF v_row.operation IN ('tenant_replacement', 'replace_lease') AND v_row.previous_lease_id IS NOT NULL THEN
    IF v_row.before_state->'previous_lease' IS NULL THEN
      RAISE EXCEPTION 'previous lease snapshot missing';
    END IF;
    IF coalesce((v_row.before_state->'previous_lease'->>'is_active')::boolean, false) THEN
      IF EXISTS (
        SELECT 1 FROM public.leases
        WHERE unit_id = v_row.unit_id
          AND is_active = true
          AND id IS DISTINCT FROM v_row.lease_id
          AND id IS DISTINCT FROM v_row.previous_lease_id
      ) THEN
        RAISE EXCEPTION 'another valid lease still occupies this unit';
      END IF;
    END IF;
    PERFORM public.lease_import_restore_lease_from_snapshot(v_row.previous_lease_id, v_row.before_state->'previous_lease');
    UPDATE public.leases
    SET is_active = false,
        termination_reason = 'correction',
        updated_at = now()
    WHERE id = v_row.lease_id;
    v_changed := true;
  ELSIF v_row.operation IN ('new_lease', 'future_lease') THEN
    UPDATE public.leases
    SET is_active = false,
        termination_reason = 'correction',
        updated_at = now()
    WHERE id = v_row.lease_id;
    v_changed := true;
  ELSIF v_row.operation IN ('update', 'lease_extension', 'import_annex', 'agreed_end') THEN
    IF v_row.before_state->'lease' IS NULL THEN
      RAISE EXCEPTION 'lease snapshot missing';
    END IF;
    PERFORM public.lease_import_restore_lease_from_snapshot(v_row.lease_id, v_row.before_state->'lease');
    v_changed := true;
  ELSIF v_row.operation = 'future_activation' THEN
    IF v_row.before_state->'lease' IS NULL THEN
      RAISE EXCEPTION 'lease snapshot missing';
    END IF;
    PERFORM public.lease_import_restore_lease_from_snapshot(v_row.lease_id, v_row.before_state->'lease');
    IF v_row.previous_lease_id IS NOT NULL AND v_row.before_state->'previous_lease' IS NOT NULL THEN
      PERFORM public.lease_import_restore_lease_from_snapshot(v_row.previous_lease_id, v_row.before_state->'previous_lease');
    END IF;
    v_changed := true;
  ELSIF v_row.operation = 'future_cancellation' THEN
    IF v_row.before_state->'lease' IS NULL THEN
      RAISE EXCEPTION 'lease snapshot missing';
    END IF;
    PERFORM public.lease_import_restore_lease_from_snapshot(v_row.lease_id, v_row.before_state->'lease');
    v_changed := true;
  ELSE
    RAISE EXCEPTION 'correction is not supported for this operation';
  END IF;

  IF NOT v_changed THEN
    RAISE EXCEPTION 'correction did not change business state';
  END IF;

  SELECT count(*) INTO v_other_active
  FROM public.leases
  WHERE unit_id = v_row.unit_id
    AND is_active = true
    AND id IS DISTINCT FROM v_row.lease_id;
  PERFORM public.lease_import_refresh_unit_occupancy(v_row.unit_id);

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key, payload_hash,
    document_ref, linked_documents, effective_date, actor_user_id, approved_by_user_id,
    reason, notes, before_state, after_state
  ) VALUES (
    v_row.manager_id, v_row.property_id, v_row.unit_id, v_row.lease_id, v_row.tenant_id,
    v_row.previous_lease_id, v_row.previous_tenant_id, 'correction', v_new_key,
    md5(v_new_key || p_reason),
    v_row.document_ref, v_row.linked_documents, (now() AT TIME ZONE 'Asia/Jerusalem')::date,
    v_uid, v_uid, p_reason, 'correction of ' || v_row.id::text,
    public.lease_import_business_snapshot(v_row.lease_id, v_row.unit_id, v_row.tenant_id, v_row.previous_lease_id, v_row.document_ref, v_row.linked_documents),
    public.lease_import_business_snapshot(v_row.lease_id, v_row.unit_id, v_row.tenant_id, v_row.previous_lease_id, v_row.document_ref, v_row.linked_documents)
  );

  RETURN jsonb_build_object('ok', true, 'replayed', false, 'other_active_leases', v_other_active);
EXCEPTION
  WHEN unique_violation THEN
    IF EXISTS (
      SELECT 1 FROM public.lease_rental_history
      WHERE manager_id = v_uid AND idempotency_key = 'correct:' || p_history_id::text
    ) THEN
      RETURN jsonb_build_object('ok', true, 'replayed', true);
    END IF;
    RAISE;
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_due_future_lease_atomic(p_lease_id uuid, p_approved boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_lease public.leases%ROWTYPE;
  v_prev public.leases%ROWTYPE;
  v_unit public.property_units%ROWTYPE;
  v_key text;
  v_overlap int;
  v_created_as_future boolean;
  v_before jsonb;
BEGIN
  v_uid := public.lease_persist_assert_actor();
  IF NOT coalesce(p_approved, false) THEN
    RAISE EXCEPTION 'activation approval required';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NULL THEN
    RAISE EXCEPTION 'lease_rental_history is not available';
  END IF;

  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease not permitted';
  END IF;
  IF v_lease.unit_id IS NULL THEN
    RAISE EXCEPTION 'unit no longer valid';
  END IF;

  PERFORM public.lease_import_lock_unit(v_lease.unit_id);
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext('activate:' || p_lease_id::text));
  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id FOR UPDATE;
  IF NOT FOUND OR v_lease.property_id IS NULL
     OR NOT public.lease_import_can_manage_property(v_lease.property_id) THEN
    RAISE EXCEPTION 'lease not permitted';
  END IF;

  IF v_lease.is_active THEN
    RAISE EXCEPTION 'lease is already active';
  END IF;
  IF v_lease.terminated_date IS NOT NULL
     OR coalesce(v_lease.termination_reason, '') IN ('correction', 'future_cancellation', 'cancel_future_lease') THEN
    RAISE EXCEPTION 'cancelled or corrected lease cannot be activated';
  END IF;
  IF v_lease.end_date IS NOT NULL AND v_lease.end_date < v_today THEN
    RAISE EXCEPTION 'ended lease cannot be activated';
  END IF;
  IF v_lease.start_date > v_today THEN
    RAISE EXCEPTION 'future lease not yet effective';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.lease_rental_history
    WHERE lease_id = v_lease.id AND operation = 'future_lease'
  ) INTO v_created_as_future;
  IF NOT v_created_as_future THEN
    RAISE EXCEPTION 'only a previously approved future lease can be activated';
  END IF;

  v_key := 'activate:' || v_lease.id::text;
  IF EXISTS (SELECT 1 FROM public.lease_rental_history WHERE manager_id = v_lease.manager_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true, 'lease_id', v_lease.id);
  END IF;

  SELECT * INTO v_unit FROM public.property_units WHERE id = v_lease.unit_id;
  IF NOT FOUND OR v_unit.property_id IS DISTINCT FROM v_lease.property_id THEN
    RAISE EXCEPTION 'unit no longer valid';
  END IF;
  IF NOT public.lease_import_can_manage_property(v_lease.property_id) THEN
    RAISE EXCEPTION 'property not permitted';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.tenants t
    WHERE t.id = v_lease.tenant_id
      AND (
        t.manager_id = v_uid OR t.broker_id = v_uid OR public.is_admin()
        OR t.manager_id = v_lease.manager_id OR t.property_id = v_lease.property_id
      )
  ) THEN
    RAISE EXCEPTION 'tenant not permitted';
  END IF;

  SELECT count(*) INTO v_overlap
  FROM public.leases l
  WHERE l.unit_id = v_lease.unit_id
    AND l.id <> v_lease.id
    AND coalesce(l.termination_reason, '') NOT IN ('correction', 'future_cancellation', 'cancel_future_lease')
    AND l.terminated_date IS NULL
    AND l.start_date <= coalesce(v_lease.end_date, 'infinity'::date)
    AND coalesce(l.end_date, 'infinity'::date) >= v_lease.start_date;
  IF v_overlap > 0 THEN
    RAISE EXCEPTION 'previous lease still overlaps';
  END IF;

  SELECT * INTO v_prev
  FROM public.leases
  WHERE unit_id = v_lease.unit_id
    AND id <> v_lease.id
    AND is_active = true
  ORDER BY start_date DESC, id
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_prev.end_date IS NULL THEN
      RAISE EXCEPTION 'previous lease has no end date';
    END IF;
    IF v_prev.end_date >= v_lease.start_date THEN
      RAISE EXCEPTION 'previous lease still overlaps';
    END IF;
  END IF;

  v_before := public.lease_import_business_snapshot(
    v_lease.id, v_lease.unit_id, v_lease.tenant_id, v_prev.id, NULL, '[]'::jsonb
  );

  IF v_prev.id IS NOT NULL THEN
    UPDATE public.leases
    SET is_active = false,
        terminated_date = coalesce(terminated_date, v_prev.end_date),
        termination_reason = coalesce(termination_reason, 'future_activation'),
        updated_at = now()
    WHERE id = v_prev.id;
  END IF;

  UPDATE public.leases SET is_active = true, updated_at = now() WHERE id = v_lease.id;
  PERFORM public.lease_import_refresh_unit_occupancy(v_lease.unit_id);

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id,
    previous_lease_id, previous_tenant_id, operation, idempotency_key, payload_hash,
    effective_date, actor_user_id, approved_by_user_id, reason, before_state, after_state
  ) VALUES (
    v_lease.manager_id, v_lease.property_id, v_lease.unit_id, v_lease.id, v_lease.tenant_id,
    v_prev.id, v_prev.tenant_id, 'future_activation', v_key, md5(v_key),
    v_lease.start_date, v_uid, v_uid, 'future_activation',
    v_before,
    public.lease_import_business_snapshot(v_lease.id, v_lease.unit_id, v_lease.tenant_id, v_prev.id, NULL, '[]'::jsonb)
  );

  RETURN jsonb_build_object('ok', true, 'replayed', false, 'lease_id', v_lease.id);
EXCEPTION
  WHEN unique_violation THEN
    IF EXISTS (
      SELECT 1 FROM public.lease_rental_history
      WHERE idempotency_key = 'activate:' || p_lease_id::text
    ) THEN
      RETURN jsonb_build_object('ok', true, 'replayed', true, 'lease_id', p_lease_id);
    END IF;
    RAISE;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_future_lease_atomic(p_lease_id uuid, p_approved boolean, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_lease public.leases%ROWTYPE;
  v_key text;
  v_before jsonb;
BEGIN
  v_uid := public.lease_persist_assert_actor();
  IF coalesce(p_approved, false) IS NOT TRUE OR nullif(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'future lease cancellation requires approval and reason';
  END IF;

  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lease cancel not permitted';
  END IF;
  IF v_lease.unit_id IS NULL THEN
    RAISE EXCEPTION 'unit no longer valid';
  END IF;

  PERFORM public.lease_import_lock_unit(v_lease.unit_id);
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext('cancel-future:' || p_lease_id::text));
  SELECT * INTO v_lease FROM public.leases WHERE id = p_lease_id FOR UPDATE;
  IF NOT FOUND OR v_lease.property_id IS NULL
     OR NOT public.lease_import_can_manage_property(v_lease.property_id) THEN
    RAISE EXCEPTION 'lease cancel not permitted';
  END IF;

  v_key := 'cancel-future:' || p_lease_id::text;
  IF EXISTS (SELECT 1 FROM public.lease_rental_history WHERE manager_id = v_lease.manager_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object('ok', true, 'replayed', true, 'lease_id', p_lease_id);
  END IF;

  IF v_lease.is_active OR v_lease.terminated_date IS NOT NULL THEN
    RAISE EXCEPTION 'only an inactive unterminated future lease can be cancelled';
  END IF;
  IF v_lease.start_date <= v_today THEN
    RAISE EXCEPTION 'due future lease must be activated or reviewed, not cancelled as future';
  END IF;
  IF coalesce(v_lease.termination_reason, '') IN ('correction', 'future_cancellation', 'cancel_future_lease') THEN
    RAISE EXCEPTION 'cancelled or corrected lease cannot be cancelled again';
  END IF;

  v_before := public.lease_import_business_snapshot(
    v_lease.id, v_lease.unit_id, v_lease.tenant_id, NULL, NULL, '[]'::jsonb
  );

  UPDATE public.leases
  SET terminated_date = v_today,
      termination_reason = 'future_cancellation',
      notes = concat_ws(' · ', notes, p_reason),
      updated_at = now()
  WHERE id = p_lease_id;

  INSERT INTO public.lease_rental_history (
    manager_id, property_id, unit_id, lease_id, tenant_id, operation, idempotency_key, payload_hash,
    effective_date, actor_user_id, approved_by_user_id, reason, notes, before_state, after_state
  ) VALUES (
    v_lease.manager_id, v_lease.property_id, v_lease.unit_id, v_lease.id, v_lease.tenant_id,
    'future_cancellation', v_key, md5(v_key || p_reason),
    v_lease.start_date, v_uid, v_uid, 'future_cancellation', p_reason,
    v_before,
    public.lease_import_business_snapshot(v_lease.id, v_lease.unit_id, v_lease.tenant_id, NULL, NULL, '[]'::jsonb)
  );

  RETURN jsonb_build_object('ok', true, 'replayed', false, 'lease_id', p_lease_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_due_future_leases_batch(p_approved boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Jerusalem')::date;
  v_row record;
  v_result jsonb;
  v_activated uuid[] := ARRAY[]::uuid[];
  v_blocked jsonb := '[]'::jsonb;
BEGIN
  v_uid := public.lease_persist_assert_actor();
  IF coalesce(p_approved, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'future lease activation requires explicit approval';
  END IF;

  FOR v_row IN
    SELECT l.id
    FROM public.leases l
    WHERE l.is_active = false
      AND l.property_id IS NOT NULL
      AND public.lease_import_can_manage_property(l.property_id)
      AND l.terminated_date IS NULL
      AND l.start_date <= v_today
      AND EXISTS (
        SELECT 1 FROM public.lease_rental_history h
        WHERE h.lease_id = l.id AND h.operation = 'future_lease'
      )
    ORDER BY l.start_date, l.id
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

REVOKE ALL ON FUNCTION public.lease_persist_assert_actor() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_can_manage_property(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_lock_unit(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_payload_hash(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_lease_snapshot(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_unit_snapshot(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_tenant_snapshot(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_business_snapshot(uuid, uuid, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_refresh_unit_occupancy(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lease_import_restore_lease_from_snapshot(uuid, jsonb) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.apply_lease_import_atomic(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.correct_lease_import_atomic(uuid, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.activate_due_future_lease_atomic(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_future_lease_atomic(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.activate_due_future_leases_batch(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_lease_import_atomic(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.correct_lease_import_atomic(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_due_future_lease_atomic(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_future_lease_atomic(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_due_future_leases_batch(boolean) TO authenticated;

DO $$
BEGIN
  IF to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NULL
     OR to_regprocedure('public.correct_lease_import_atomic(uuid, text, boolean)') IS NULL
     OR to_regprocedure('public.activate_due_future_lease_atomic(uuid, boolean)') IS NULL
     OR to_regprocedure('public.cancel_future_lease_atomic(uuid, boolean, text)') IS NULL THEN
    RAISE EXCEPTION 'stage 3 verify failed: rpc missing';
  END IF;
  IF coalesce((SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton), true) THEN
    RAISE EXCEPTION 'stage 3 verify failed: persist gate is not off';
  END IF;
  IF has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'stage 3 verify failed: anon execute';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30
     OR (SELECT count(*) FROM public.lease_rental_history) <> 0 THEN
    RAISE EXCEPTION 'stage 3 verify failed: business counts changed';
  END IF;
END;
$$;

COMMIT;

SELECT 'stage3_apply_and_verify' AS check_name, 'passed' AS actual, 'passed' AS expected;
