# קודי SQL מלאים להעתקה — NexEstate

יעד בלבד: ynpdtbgmbunntckqmcaf. כל בלוק מועתק במלואו ל-SQL Editor. אין עריכה ידנית. כל שלב רגיש רץ בנפרד אחרי אימות.

## stage1-storage-uat-cleanup-verify.sql

```sql
-- STAGE 1 UAT CLEANUP VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after deleting the two UAT objects via Storage UI or Storage API only.

SELECT count(*) AS remaining_uat_objects
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%';

SELECT count(*) AS ai_lease_imports_after_cleanup
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports';

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## record-stage1-migration.sql

```sql
-- Run ONLY after Stage 1 Verify passed AND Storage UAT succeeded.
-- Records manual apply in migration history (metadata only — DDL already applied).
-- Target: ynpdtbgmbunntckqmcaf

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261219130000', 'storage_policy_helper_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261219130000';
```

## stage2-history-preflight.sql

```sql
-- STAGE 2 PREFLIGHT — lease_rental_history — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261219130000', '20261223160000', '20261223170000')
ORDER BY version;

SELECT 'history_table_exists' AS check_name,
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text AS actual,
       'false' AS expected
UNION ALL
SELECT 'is_admin_exists',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'is_admin'
       )::text,
       'true'
UNION ALL
SELECT 'is_admin_security_definer',
       coalesce((
         SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'is_admin'
       ), false)::text,
       'true'
UNION ALL
SELECT 'leases_admin_policy_exists',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'Admins full access leases')::text,
       'true'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'stage2_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text,
       'false';
```

## stage2-history-apply.sql

```sql
-- STAGE 2 APPLY — lease_rental_history — atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only.
-- RLS: brokers read own rows (manager_id = auth.uid()). Platform admins use existing public.is_admin()
-- (admin/superadmin, ban-aware) — same gate as leases "Admins full access leases". No broker cross-account read.

BEGIN;

CREATE TABLE IF NOT EXISTS public.lease_rental_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES public.profiles(id),
  property_id uuid REFERENCES public.properties(id),
  unit_id uuid REFERENCES public.property_units(id),
  lease_id uuid REFERENCES public.leases(id),
  tenant_id uuid REFERENCES public.tenants(id),
  previous_lease_id uuid REFERENCES public.leases(id),
  previous_tenant_id uuid REFERENCES public.tenants(id),
  operation text NOT NULL CHECK (operation IN (
    'new_lease',
    'update',
    'tenant_replacement',
    'future_lease',
    'replace_lease',
    'lease_extension',
    'import_annex',
    'agreed_end',
    'future_activation',
    'future_cancellation',
    'correction'
  )),
  idempotency_key text NOT NULL,
  document_ref text,
  linked_documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  effective_date date,
  executed_at timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid REFERENCES public.profiles(id),
  approved_by_user_id uuid REFERENCES public.profiles(id),
  reason text,
  notes text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (manager_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS lease_rental_history_manager_unit_idx
  ON public.lease_rental_history (manager_id, unit_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS lease_rental_history_manager_tenant_idx
  ON public.lease_rental_history (manager_id, tenant_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS lease_rental_history_manager_lease_idx
  ON public.lease_rental_history (manager_id, lease_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS lease_rental_history_manager_property_idx
  ON public.lease_rental_history (manager_id, property_id, executed_at DESC);

ALTER TABLE public.lease_rental_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
CREATE POLICY lease_rental_history_select_own ON public.lease_rental_history
  FOR SELECT TO authenticated
  USING (manager_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;

CREATE OR REPLACE FUNCTION public.lease_rental_history_forbid_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'lease_rental_history is append-only';
END;
$$;

DROP TRIGGER IF EXISTS lease_rental_history_no_update ON public.lease_rental_history;
CREATE TRIGGER lease_rental_history_no_update
  BEFORE UPDATE OR DELETE ON public.lease_rental_history
  FOR EACH ROW
  EXECUTE FUNCTION public.lease_rental_history_forbid_mutation();

REVOKE ALL ON public.lease_rental_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lease_rental_history TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.lease_rental_history FROM authenticated, anon, PUBLIC;

REVOKE ALL ON FUNCTION public.lease_rental_history_forbid_mutation() FROM PUBLIC;

COMMIT;
```

## stage2-history-verify.sql

```sql
-- STAGE 2 VERIFY — lease_rental_history — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT 'history_rows' AS check_name,
       (SELECT count(*)::text FROM public.lease_rental_history) AS actual,
       '0' AS expected
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'select_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT')::text, 'true'
UNION ALL
SELECT 'insert_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT')::text, 'false'
UNION ALL
SELECT 'update_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE')::text, 'false'
UNION ALL
SELECT 'delete_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE')::text, 'false'
UNION ALL
SELECT 'rls_enabled', (
  SELECT c.relrowsecurity::text FROM pg_class c
  WHERE c.oid = 'public.lease_rental_history'::regclass
), 'true'
UNION ALL
SELECT 'trigger_exists', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_update'
)::text, 'true';

SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS qual, pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy
WHERE polrelid = 'public.lease_rental_history'::regclass
ORDER BY polname;

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'lease_rental_history'
ORDER BY indexname;
```

## record-stage2-migration.sql

```sql
-- Run ONLY after stage2-history-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261223160000', 'lease_rental_history_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223160000';
```

## stage3-atomic-rpc-preflight.sql

```sql
-- STAGE 3 PREFLIGHT — atomic persist RPCs — READ ONLY
-- Requires Stage 2 applied. Export each result grid to CSV.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261223160000', '20261223170000')
ORDER BY version;

SELECT 'history_table_exists' AS check_name,
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'apply_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
)::text, 'false'
UNION ALL
SELECT 'correct_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'correct_lease_import_atomic'
)::text, 'false'
UNION ALL
SELECT 'activate_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_lease_atomic'
)::text, 'false'
UNION ALL
SELECT 'ban_helper_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'admin_is_user_banned'
)::text, 'true'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'false';

SELECT t.typname AS enum_name, e.enumlabel, e.enumsortorder
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname IN ('tenant_type', 'tenant_status', 'finance_rent_amount_basis')
ORDER BY t.typname, e.enumsortorder;
```

## stage3-atomic-rpc-apply.sql

```sql
-- STAGE 3 APPLY — atomic persist RPCs — single atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only. Requires stage 2 applied.
-- Does not enable VITE_ENABLE_AI_LEASE_PERSIST.

BEGIN;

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

COMMIT;
```

## stage3-atomic-rpc-verify.sql

```sql
-- STAGE 3 VERIFY — atomic persist RPCs — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'history_rows', (SELECT count(*)::text FROM public.lease_rental_history), '0'
UNION ALL
SELECT 'apply_rpc_exec_auth', has_function_privilege('authenticated', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'apply_rpc_exec_anon', has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_rpc_exec_public', has_function_privilege('public', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'correct_rpc_exec_auth', has_function_privilege('authenticated', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'correct_rpc_exec_anon', has_function_privilege('anon', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'activate_rpc_exec_auth', has_function_privilege('authenticated', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'activate_rpc_exec_anon', has_function_privilege('anon', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_security_definer', (
  SELECT p.prosecdef::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_search_path_ok', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_checks_banned', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%admin_is_user_banned%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true';

SELECT p.proname,
       p.prosecdef AS security_definer,
       pg_get_userbyid(p.proowner) AS owner
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'apply_lease_import_atomic',
    'correct_lease_import_atomic',
    'activate_due_future_lease_atomic'
  )
ORDER BY p.proname;
```

## record-stage3-migration.sql

```sql
-- Run ONLY after stage3-atomic-rpc-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261223170000', 'lease_import_atomic_rpc_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';
```

## stage3b-contract-fields-preflight.sql

```sql
-- STAGE 3b PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after Stage 3 verify passed. Stop if any expected value fails.

SELECT 'atomic_rpc_exists' AS check_name,
       (to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'contract_fields_rpc_exists',
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       )::text,
       'false'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'true'
UNION ALL
SELECT 'stage3b_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224120000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## stage3b-contract-fields-apply.sql

```sql
-- STAGE 3b APPLY — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Missing document values never overwrite existing lease columns.
-- Required before persist when contract_fields are sent in the atomic payload.
-- Authenticated clients cannot EXECUTE this function directly; only the atomic persist RPC may call it.

BEGIN;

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

REVOKE ALL ON FUNCTION public.apply_lease_contract_fields(uuid, jsonb) FROM PUBLIC, anon, authenticated;

COMMIT;
```

## stage3b-contract-fields-verify.sql

```sql
-- STAGE 3b VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Stop if any expected value fails.

SELECT 'contract_fields_rpc_exists' AS check_name,
       exists(
         SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       )::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'security_definer',
       (
         SELECT p.prosecdef::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'search_path_ok',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%')::text
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'authenticated_execute',
       has_function_privilege('authenticated', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')::text,
       'false'
UNION ALL
SELECT 'anon_execute',
       has_function_privilege('anon', 'public.apply_lease_contract_fields(uuid,jsonb)', 'EXECUTE')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## record-stage3b-migration.sql

```sql
-- Run ONLY after stage3b-contract-fields-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261224120000', 'lease_import_contract_fields_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';
```

## stage4-persist-preflight.sql

```sql
-- STAGE 4 PREFLIGHT — persist dependencies — READ ONLY
-- Do not enable VITE_ENABLE_AI_LEASE_PERSIST unless every expected value matches.
-- Export each result grid to CSV.

SELECT 'stage1_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'stage2_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text,
       'true'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'true'
UNION ALL
SELECT 'helper_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
)::text, 'true'
UNION ALL
SELECT 'history_table_exists', (to_regclass('public.lease_rental_history') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'apply_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
)::text, 'true'
UNION ALL
SELECT 'correct_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'correct_lease_import_atomic'
)::text, 'true'
UNION ALL
SELECT 'activate_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_lease_atomic'
)::text, 'true'
UNION ALL
SELECT 'stage3b_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224120000')::text,
       'true'
UNION ALL
SELECT 'contract_fields_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
)::text, 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
), 'true'
UNION ALL
SELECT 'profile_select_authenticated', has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT')::text, 'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261219130000', '20261223160000', '20261223170000', '20261224120000')
ORDER BY version;
```


