# קודי SQL מלאים להעתקה — NexEstate

יעד בלבד: ynpdtbgmbunntckqmcaf. כל בלוק מועתק במלואו ל-SQL Editor. אין עריכה ידנית. כל שלב רגיש רץ בנפרד אחרי אימות.

Stage 1 כבר נרשם. אין להריץ שוב את record-stage1 אלא לאימות. שאילתות Storage מתעלמות מ-`.emptyFolderPlaceholder`.

## stage1-storage-uat-cleanup-verify.sql

```sql
-- STAGE 1 UAT CLEANUP VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after deleting the two UAT objects via Storage UI or Storage API only.
-- Ignore Storage folder markers named .emptyFolderPlaceholder (0-byte UI placeholders).

SELECT count(*) AS remaining_uat_objects
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%'
  AND name NOT LIKE '%/.emptyFolderPlaceholder'
  AND name <> '.emptyFolderPlaceholder';

SELECT count(*) AS empty_folder_placeholders
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND (name LIKE '%/.emptyFolderPlaceholder' OR name = '.emptyFolderPlaceholder');

SELECT count(*) AS ai_lease_imports_excluding_placeholder
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name NOT LIKE '%/.emptyFolderPlaceholder'
  AND name <> '.emptyFolderPlaceholder';

SELECT count(*) AS ai_lease_imports_including_placeholder
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports';

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'remaining_uat_objects',
       (SELECT count(*)::text FROM storage.objects
        WHERE bucket_id = 'ai-lease-imports'
          AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%'
          AND name NOT LIKE '%/.emptyFolderPlaceholder'
          AND name <> '.emptyFolderPlaceholder'),
       '0'
UNION ALL
SELECT 'ai_lease_imports_excluding_placeholder',
       (SELECT count(*)::text FROM storage.objects
        WHERE bucket_id = 'ai-lease-imports'
          AND name NOT LIKE '%/.emptyFolderPlaceholder'
          AND name <> '.emptyFolderPlaceholder'),
       '12';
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
WHERE version IN ('20261219130000', '20261223160000', '20261223170000', '20261224120000')
ORDER BY version;

SELECT 'stage1_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'history_table_exists',
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text,
       'false'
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

DROP TRIGGER IF EXISTS lease_rental_history_no_truncate ON public.lease_rental_history;
CREATE TRIGGER lease_rental_history_no_truncate
  BEFORE TRUNCATE ON public.lease_rental_history
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.lease_rental_history_forbid_mutation();

REVOKE ALL ON public.lease_rental_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lease_rental_history TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.lease_rental_history FROM authenticated, anon, PUBLIC;

REVOKE ALL ON FUNCTION public.lease_rental_history_forbid_mutation() FROM PUBLIC, anon, authenticated;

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
SELECT 'truncate_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'TRUNCATE')::text, 'false'
UNION ALL
SELECT 'anon_select', has_table_privilege('anon', 'public.lease_rental_history', 'SELECT')::text, 'false'
UNION ALL
SELECT 'public_table_acl_empty',
       (
         NOT EXISTS (
           SELECT 1
           FROM pg_class c
           CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS a
           WHERE c.oid = 'public.lease_rental_history'::regclass
             AND a.grantee = 0
         )
       )::text,
       'true'
UNION ALL
SELECT 'rls_enabled', (
  SELECT c.relrowsecurity::text FROM pg_class c
  WHERE c.oid = 'public.lease_rental_history'::regclass
), 'true'
UNION ALL
SELECT 'update_delete_trigger', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_update' AND NOT tgisinternal
)::text, 'true'
UNION ALL
SELECT 'truncate_trigger', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_truncate' AND NOT tgisinternal
)::text, 'true'
UNION ALL
SELECT 'forbid_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'lease_rental_history_forbid_mutation'
       ), false)::text,
       'true';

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

## stage2-history-rollback.sql

```sql
-- STAGE 2 ROLLBACK — lease_rental_history — atomic transaction
-- Export history rows first if any exist. Run unrecord-stage2-migration.sql if version was recorded.

BEGIN;

DROP TRIGGER IF EXISTS lease_rental_history_no_truncate ON public.lease_rental_history;
DROP TRIGGER IF EXISTS lease_rental_history_no_update ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
DROP TABLE IF EXISTS public.lease_rental_history;
DROP FUNCTION IF EXISTS public.lease_rental_history_forbid_mutation();

COMMIT;

SELECT (to_regclass('public.lease_rental_history') IS NULL) AS history_table_dropped;
```

## unrecord-stage2-migration.sql

```sql
-- Run ONLY if stage 2 was rolled back after record-stage2-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261223160000';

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
WHERE version IN ('20261223160000', '20261223170000', '20261224120000')
ORDER BY version;

SELECT 'stage2_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'history_table_exists',
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text,
       'true'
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
SELECT 'persist_gate_exists',
       (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text,
       'false'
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
-- Creates a server persist gate that stays OFF. Does not enable VITE_ENABLE_AI_LEASE_PERSIST.
-- Missing payload values never overwrite. Present approved values do update existing lease columns.

BEGIN;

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

CREATE OR REPLACE FUNCTION public.lease_import_lease_snapshot(p_lease_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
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
    'terms', l.terms
  )
  FROM public.leases l
  WHERE l.id = p_lease_id;
$$;

REVOKE ALL ON FUNCTION public.lease_import_lease_snapshot(uuid) FROM PUBLIC, anon, authenticated;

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
  v_fields_approved boolean := coalesce((p_payload->>'fields_approved')::boolean, false);
  v_property public.properties%ROWTYPE;
  v_unit public.property_units%ROWTYPE;
  v_prev public.leases%ROWTYPE;
  v_current public.leases%ROWTYPE;
  v_existing public.lease_rental_history%ROWTYPE;
  v_new_lease_id uuid;
  v_overlap int;
  v_before jsonb;
  v_lease_before jsonb;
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
    IF NOT v_fields_approved THEN
      RAISE EXCEPTION 'approved field update required';
    END IF;
    SELECT * INTO v_current FROM public.leases WHERE id = v_lease_id FOR UPDATE;
    IF NOT FOUND OR v_current.unit_id IS DISTINCT FROM v_unit_id
       OR (v_current.manager_id IS DISTINCT FROM v_uid AND NOT public.is_admin()) THEN
      RAISE EXCEPTION 'lease update not permitted';
    END IF;
    v_lease_before := public.lease_import_lease_snapshot(v_lease_id);
    UPDATE public.leases
    SET start_date = coalesce(v_start, start_date),
        end_date = coalesce(v_end, end_date),
        monthly_rent = coalesce(v_rent, monthly_rent),
        deposit = coalesce(v_deposit, deposit),
        include_vat = coalesce(v_include_vat, include_vat),
        vat_rate = coalesce(v_vat_rate, vat_rate),
        monthly_rent_amount_basis = CASE
          WHEN v_basis <> 'unknown' THEN v_basis::public.finance_rent_amount_basis
          ELSE monthly_rent_amount_basis
        END,
        updated_at = now()
    WHERE id = v_lease_id;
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
    PERFORM public.apply_lease_contract_fields(
      v_new_lease_id,
      p_payload->'contract_fields' || jsonb_build_object('fields_approved', v_fields_approved OR v_operation <> 'update')
    );
  END IF;

  v_before := coalesce(p_payload->'before_state', '{}'::jsonb)
    || jsonb_build_object(
      'previousEndDate', v_prev.end_date,
      'previousTerminatedDate', v_prev.terminated_date,
      'previousTerminationReason', v_prev.termination_reason,
      'previousLeaseActive', v_prev.is_active,
      'lease', v_lease_before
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
    coalesce(p_payload->'after_state', '{}'::jsonb) || jsonb_build_object(
      'lease', public.lease_import_lease_snapshot(v_new_lease_id)
    )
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
  v_lease jsonb;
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

  v_lease := v_row.before_state->'lease';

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
  ELSIF v_row.operation IN ('update', 'lease_extension', 'import_annex') AND v_lease IS NOT NULL AND jsonb_typeof(v_lease) = 'object' THEN
    UPDATE public.leases
    SET start_date = coalesce((v_lease->>'start_date')::date, start_date),
        end_date = (v_lease->>'end_date')::date,
        monthly_rent = coalesce((v_lease->>'monthly_rent')::numeric, monthly_rent),
        deposit = (v_lease->>'deposit')::numeric,
        include_vat = CASE WHEN v_lease ? 'include_vat' THEN (v_lease->>'include_vat')::boolean ELSE include_vat END,
        vat_rate = coalesce((v_lease->>'vat_rate')::numeric, vat_rate),
        monthly_rent_amount_basis = coalesce((v_lease->>'monthly_rent_amount_basis')::public.finance_rent_amount_basis, monthly_rent_amount_basis),
        payment_frequency = v_lease->>'payment_frequency',
        payment_day = (v_lease->>'payment_day')::integer,
        index_linked = CASE WHEN v_lease ? 'index_linked' THEN (v_lease->>'index_linked')::boolean ELSE index_linked END,
        index_base = (v_lease->>'index_base')::numeric,
        rent_increase_type = v_lease->>'rent_increase_type',
        rent_increase_value = (v_lease->>'rent_increase_value')::numeric,
        rent_increase_frequency = v_lease->>'rent_increase_frequency',
        security_deposit_type = v_lease->>'security_deposit_type',
        security_deposit_amount = (v_lease->>'security_deposit_amount')::numeric,
        security_deposit_details = v_lease->>'security_deposit_details',
        security_check_amount = (v_lease->>'security_check_amount')::numeric,
        security_check_details = v_lease->>'security_check_details',
        special_terms = v_lease->>'special_terms',
        notice_period_days = (v_lease->>'notice_period_days')::integer,
        terms = coalesce(v_lease->'terms', terms),
        updated_at = now()
    WHERE id = v_row.lease_id
      AND (manager_id = v_uid OR public.is_admin());
    IF NOT FOUND THEN
      RAISE EXCEPTION 'lease correction not permitted';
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
SELECT 'persist_gate_exists', (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
UNION ALL
SELECT 'apply_rpc_exec_auth', has_function_privilege('authenticated', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'apply_rpc_exec_anon', has_function_privilege('anon', 'public.apply_lease_import_atomic(jsonb)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'apply_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'correct_rpc_exec_auth', has_function_privilege('authenticated', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'correct_rpc_exec_anon', has_function_privilege('anon', 'public.correct_lease_import_atomic(uuid, text, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'correct_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'activate_rpc_exec_auth', has_function_privilege('authenticated', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'true'
UNION ALL
SELECT 'activate_rpc_exec_anon', has_function_privilege('anon', 'public.activate_due_future_lease_atomic(uuid, boolean)', 'EXECUTE')::text, 'false'
UNION ALL
SELECT 'activate_rpc_public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.activate_due_future_lease_atomic(uuid, boolean)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'apply_security_definer', (
  SELECT p.prosecdef::text FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'correct_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'activate_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.activate_due_future_lease_atomic(uuid, boolean)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'apply_checks_banned', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%admin_is_user_banned%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_checks_persist_gate', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%lease_persist_writes_enabled%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_includes_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%apply_lease_contract_fields%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'correct_restores_contract_fields', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%payment_frequency%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.correct_lease_import_atomic(uuid, text, boolean)'::regprocedure
), 'true';

SELECT p.proname,
       p.prosecdef AS security_definer,
       p.proconfig,
       pg_get_userbyid(p.proowner) AS owner
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'apply_lease_import_atomic',
    'correct_lease_import_atomic',
    'activate_due_future_lease_atomic',
    'lease_persist_writes_enabled'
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

## stage3-atomic-rpc-rollback.sql

```sql
-- STAGE 3 ROLLBACK — atomic persist RPCs — atomic transaction
-- Does not undo lease/history rows. Run unrecord-stage3-migration.sql if version was recorded.
-- Leaves lease_rental_history in place. Persist gate is dropped with the RPCs.

BEGIN;

DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_lease_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_persist_writes_enabled();
DROP POLICY IF EXISTS lease_persist_runtime_select_authenticated ON public.lease_persist_runtime;
DROP TABLE IF EXISTS public.lease_persist_runtime;

COMMIT;

SELECT (to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NULL) AS apply_rpc_dropped,
       (to_regclass('public.lease_persist_runtime') IS NULL) AS persist_gate_dropped;
```

## unrecord-stage3-migration.sql

```sql
-- Run ONLY if stage 3 was rolled back after record-stage3-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';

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
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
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
-- Present values update existing columns only when fields_approved is true.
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
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ), false)::text,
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
SELECT 'public_execute',
       (
         EXISTS (
           SELECT 1
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
           WHERE p.oid = 'public.apply_lease_contract_fields(uuid,jsonb)'::regprocedure
             AND a.grantee = 0
             AND a.privilege_type = 'EXECUTE'
         )
       )::text,
       'false'
UNION ALL
SELECT 'approved_overwrite_supported',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%fields_approved%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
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

## stage3b-contract-fields-rollback.sql

```sql
-- STAGE 3b ROLLBACK — drops contract-fields function only.
-- Does not undo lease rows. Run unrecord-stage3b-migration.sql if version was recorded.
-- After this rollback, persist with contract_fields will fail closed.

BEGIN;

DROP FUNCTION IF EXISTS public.apply_lease_contract_fields(uuid, jsonb);

COMMIT;

SELECT exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
) AS contract_fields_rpc_exists;
```

## unrecord-stage3b-migration.sql

```sql
-- Rollback metadata only — does not drop the function.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';

COMMIT;

SELECT count(*)::text AS stage3b_recorded
FROM supabase_migrations.schema_migrations
WHERE version = '20261224120000';
```

## stage4-persist-preflight.sql

```sql
-- STAGE 4 PREFLIGHT — persist dependencies — READ ONLY
-- Do not enable VITE_ENABLE_AI_LEASE_PERSIST unless every expected value matches.
-- persist_writes_enabled must stay false until a separate owner approval enables the server gate.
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
SELECT 'persist_gate_exists', (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'persist_writes_enabled',
       coalesce((SELECT writes_enabled::text FROM public.lease_persist_runtime WHERE singleton), 'missing'),
       'false'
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

## stage4-persist-enable-server-gate.sql

```sql
-- STAGE 4 ENABLE SERVER GATE — OWNER ONLY, AFTER SEPARATE PERSIST APPROVAL
-- Target: ynpdtbgmbunntckqmcaf
-- Run only after stage4-persist-preflight.sql matches every expected value
-- AND after explicit owner approval to enable business writes.
-- This does not set VITE_ENABLE_AI_LEASE_PERSIST. That remains a separate Vercel step.

BEGIN;

UPDATE public.lease_persist_runtime
SET writes_enabled = true,
    updated_at = now()
WHERE singleton;

COMMIT;

SELECT writes_enabled, updated_at
FROM public.lease_persist_runtime
WHERE singleton;
```

## stage4-persist-disable-server-gate.sql

```sql
-- STAGE 4 DISABLE SERVER GATE — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Stops further persist/correct/activate writes. Does not undo rows already saved.

BEGIN;

UPDATE public.lease_persist_runtime
SET writes_enabled = false,
    updated_at = now()
WHERE singleton;

COMMIT;

SELECT writes_enabled, updated_at
FROM public.lease_persist_runtime
WHERE singleton;
```

