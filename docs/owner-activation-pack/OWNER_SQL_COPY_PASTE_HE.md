# קודי SQL מלאים להעתקה — NexEstate

יעד בלבד: ynpdtbgmbunntckqmcaf. כל בלוק מועתק במלואו ל-SQL Editor. אין עריכה ידנית.

Stage 1 סגור. Stage 2 עצמאי. אפשר להריץ apply-and-verify כמסלול מאוחד עם תנאי עצירה בתוך טרנזקציה, ואז record בנפרד.

אין להפעיל persist, Stage 3, 3b, הוצאות או דלי חשבוניות בלי אישור נפרד.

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
-- Independent of Stage 3/3b. Does not enable persist.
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
  payload_hash text,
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

ALTER TABLE public.lease_rental_history
  ADD COLUMN IF NOT EXISTS payload_hash text;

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

## stage2-history-apply-and-verify.sql

```sql
-- STAGE 2 APPLY+VERIFY — single transaction with stop conditions
-- Target: ynpdtbgmbunntckqmcaf only.
-- Independent of Stage 3. Does not record the migration. Record separately after reviewing the result grid.
-- If any assertion fails, the whole transaction rolls back.

BEGIN;

DO $$
BEGIN
  IF NOT exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261219130000') THEN
    RAISE EXCEPTION 'stage 2 preflight failed: stage1_recorded';
  END IF;
  IF to_regclass('public.lease_rental_history') IS NOT NULL THEN
    RAISE EXCEPTION 'stage 2 preflight failed: history table already exists';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'stage 2 preflight failed: business counts changed';
  END IF;
END;
$$;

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
    'new_lease', 'update', 'tenant_replacement', 'future_lease', 'replace_lease',
    'lease_extension', 'import_annex', 'agreed_end', 'future_activation',
    'future_cancellation', 'correction'
  )),
  idempotency_key text NOT NULL,
  payload_hash text,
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

DO $$
BEGIN
  IF (SELECT count(*) FROM public.lease_rental_history) <> 0 THEN
    RAISE EXCEPTION 'stage 2 verify failed: history_rows';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT')
     OR has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT')
     OR has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE')
     OR has_table_privilege('authenticated', 'public.lease_rental_history', 'TRUNCATE') THEN
    RAISE EXCEPTION 'stage 2 verify failed: grants';
  END IF;
  IF NOT exists(SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_truncate' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'stage 2 verify failed: truncate trigger';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'stage 2 verify failed: business counts changed';
  END IF;
END;
$$;

COMMIT;

SELECT 'stage2_apply_and_verify' AS check_name, 'passed' AS actual, 'passed' AS expected;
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
       'true'
UNION ALL
SELECT 'payload_hash_column',
       exists(
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'lease_rental_history'
           AND column_name = 'payload_hash'
       )::text,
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
-- Blocks DROP when business history rows exist. Does not delete leases, tenants, units, documents, debts, or payments.
-- Run unrecord-stage2-migration.sql if version was recorded.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.lease_rental_history') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.lease_rental_history) THEN
    RAISE EXCEPTION 'rollback blocked: lease_rental_history contains business records';
  END IF;
END;
$$;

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
SELECT 'owns_property_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'owns_property'
)::text, 'true'
UNION ALL
SELECT 'payload_hash_column',
       exists(
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'lease_rental_history'
           AND column_name = 'payload_hash'
       )::text,
       'true'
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
-- Each operation has its own path. Missing values never overwrite. VAT is never invented as 18%.
-- Business before/after snapshots are built on the server.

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

COMMIT;
```

## stage3-atomic-rpc-apply-and-verify.sql

```sql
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
SELECT 'cancel_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.cancel_future_lease_atomic(uuid, boolean, text)'::regprocedure
       ), false)::text,
       'true'
UNION ALL
SELECT 'batch_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         WHERE p.oid = 'public.activate_due_future_leases_batch(boolean)'::regprocedure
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
), 'true'
UNION ALL
SELECT 'cancel_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'cancel_future_lease_atomic'
)::text, 'true'
UNION ALL
SELECT 'batch_activate_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_leases_batch'
)::text, 'true'
UNION ALL
SELECT 'apply_does_not_invent_vat_18', (
  SELECT (pg_get_functiondef(p.oid) NOT LIKE '%coalesce(v_vat_rate, 18)%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_uses_server_snapshot', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%lease_import_business_snapshot%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'apply_checks_payload_hash', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%idempotency key reused with a different payload%')::text
  FROM pg_proc p
  WHERE p.oid = 'public.apply_lease_import_atomic(jsonb)'::regprocedure
), 'true'
UNION ALL
SELECT 'correct_blocks_later_operations', (
  SELECT (pg_get_functiondef(p.oid) LIKE '%later business operations exist%')::text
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
    'cancel_future_lease_atomic',
    'activate_due_future_leases_batch',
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
-- Blocks rollback when history already contains business records written by these RPCs.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.lease_rental_history') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.lease_rental_history) THEN
    RAISE EXCEPTION 'rollback blocked: lease_rental_history contains business records';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.activate_due_future_leases_batch(boolean);
DROP FUNCTION IF EXISTS public.cancel_future_lease_atomic(uuid, boolean, text);
DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_restore_lease_from_snapshot(uuid, jsonb);
DROP FUNCTION IF EXISTS public.lease_import_refresh_unit_occupancy(uuid);
DROP FUNCTION IF EXISTS public.lease_import_business_snapshot(uuid, uuid, uuid, uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.lease_import_tenant_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_unit_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_lease_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_payload_hash(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_lock_unit(uuid);
DROP FUNCTION IF EXISTS public.lease_import_can_manage_property(uuid);
DROP FUNCTION IF EXISTS public.lease_persist_assert_actor();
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
-- Zero and false are stored when present. Present values update existing columns only when fields_approved is true.
-- Required before persist when contract_fields are sent in the atomic payload.
-- Authenticated clients cannot EXECUTE this function directly; only the atomic persist RPC may call it.
-- The persist gate is checked so a secondary RPC cannot bypass a closed write gate.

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

COMMIT;
```

## stage3b-contract-fields-apply-and-verify.sql

```sql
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
SELECT 'checks_persist_gate',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%lease_persist_writes_enabled%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
UNION ALL
SELECT 'uses_property_edit_access',
       (
         SELECT (pg_get_functiondef(p.oid) LIKE '%has_property_share%')::text
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'apply_lease_contract_fields'
       ),
       'true'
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
SELECT 'cancel_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'cancel_future_lease_atomic'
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

## expenses-preflight.sql

```sql
-- EXPENSES PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Independent of lease persist. Stop if any expected value fails.

SELECT 'operating_expenses_exists' AS check_name,
       (to_regclass('public.operating_expenses') IS NOT NULL)::text AS actual,
       'false' AS expected
UNION ALL
SELECT 'vendors_exist', (to_regclass('public.vendors') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'service_requests_exist', (to_regclass('public.service_requests') IS NOT NULL)::text, 'true'
UNION ALL
SELECT 'can_edit_property_ops_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'can_edit_property_ops'
)::text, 'true'
UNION ALL
SELECT 'can_read_property_ops_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'can_read_property_ops'
)::text, 'true'
UNION ALL
SELECT 'expenses_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224140000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## expenses-apply.sql

```sql
-- EXPENSES APPLY — operating_expenses
-- Target: ynpdtbgmbunntckqmcaf only.
-- Does not enable finance ledger writes. Does not invent demo amounts.
-- History is kept: no DELETE grant. Cancellation is a status change.

BEGIN;

CREATE TABLE IF NOT EXISTS public.operating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES public.profiles(id),
  property_id uuid NOT NULL REFERENCES public.properties(id),
  unit_id uuid REFERENCES public.property_units(id),
  vendor_id uuid REFERENCES public.vendors(id),
  service_request_id uuid REFERENCES public.service_requests(id),
  category text NOT NULL,
  description text,
  amount numeric NOT NULL CHECK (amount >= 0),
  vat_amount numeric CHECK (vat_amount IS NULL OR vat_amount >= 0),
  currency text NOT NULL DEFAULT 'ILS',
  expense_date date NOT NULL,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'partial', 'cancelled')),
  document_path text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS operating_expenses_manager_idx ON public.operating_expenses (manager_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS operating_expenses_property_idx ON public.operating_expenses (property_id, expense_date DESC);

ALTER TABLE public.operating_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS operating_expenses_select_own ON public.operating_expenses;
CREATE POLICY operating_expenses_select_own ON public.operating_expenses
  FOR SELECT TO authenticated
  USING (public.can_read_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_insert_own ON public.operating_expenses;
CREATE POLICY operating_expenses_insert_own ON public.operating_expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    manager_id = (SELECT auth.uid())
    AND (public.can_edit_property_ops(property_id) OR public.is_admin())
  );

DROP POLICY IF EXISTS operating_expenses_update_own ON public.operating_expenses;
CREATE POLICY operating_expenses_update_own ON public.operating_expenses
  FOR UPDATE TO authenticated
  USING (public.can_edit_property_ops(property_id) OR public.is_admin())
  WITH CHECK (public.can_edit_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_delete_own ON public.operating_expenses;

REVOKE ALL ON TABLE public.operating_expenses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.operating_expenses TO authenticated;
REVOKE DELETE, TRUNCATE ON TABLE public.operating_expenses FROM authenticated, anon, PUBLIC;

COMMIT;
```

## expenses-apply-and-verify.sql

```sql
-- EXPENSES APPLY+VERIFY — single transaction with stop conditions
-- Target: ynpdtbgmbunntckqmcaf only.
-- Independent of lease persist. Does not record the migration.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NOT NULL THEN
    RAISE EXCEPTION 'expenses preflight failed: table already exists';
  END IF;
  IF to_regclass('public.vendors') IS NULL OR to_regclass('public.service_requests') IS NULL THEN
    RAISE EXCEPTION 'expenses preflight failed: vendors or service_requests missing';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'expenses preflight failed: business counts changed';
  END IF;
END;
$$;

-- EXPENSES APPLY — operating_expenses
-- Target: ynpdtbgmbunntckqmcaf only.
-- Does not enable finance ledger writes. Does not invent demo amounts.
-- History is kept: no DELETE grant. Cancellation is a status change.


CREATE TABLE IF NOT EXISTS public.operating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES public.profiles(id),
  property_id uuid NOT NULL REFERENCES public.properties(id),
  unit_id uuid REFERENCES public.property_units(id),
  vendor_id uuid REFERENCES public.vendors(id),
  service_request_id uuid REFERENCES public.service_requests(id),
  category text NOT NULL,
  description text,
  amount numeric NOT NULL CHECK (amount >= 0),
  vat_amount numeric CHECK (vat_amount IS NULL OR vat_amount >= 0),
  currency text NOT NULL DEFAULT 'ILS',
  expense_date date NOT NULL,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'partial', 'cancelled')),
  document_path text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS operating_expenses_manager_idx ON public.operating_expenses (manager_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS operating_expenses_property_idx ON public.operating_expenses (property_id, expense_date DESC);

ALTER TABLE public.operating_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS operating_expenses_select_own ON public.operating_expenses;
CREATE POLICY operating_expenses_select_own ON public.operating_expenses
  FOR SELECT TO authenticated
  USING (public.can_read_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_insert_own ON public.operating_expenses;
CREATE POLICY operating_expenses_insert_own ON public.operating_expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    manager_id = (SELECT auth.uid())
    AND (public.can_edit_property_ops(property_id) OR public.is_admin())
  );

DROP POLICY IF EXISTS operating_expenses_update_own ON public.operating_expenses;
CREATE POLICY operating_expenses_update_own ON public.operating_expenses
  FOR UPDATE TO authenticated
  USING (public.can_edit_property_ops(property_id) OR public.is_admin())
  WITH CHECK (public.can_edit_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_delete_own ON public.operating_expenses;

REVOKE ALL ON TABLE public.operating_expenses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.operating_expenses TO authenticated;
REVOKE DELETE, TRUNCATE ON TABLE public.operating_expenses FROM authenticated, anon, PUBLIC;

DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NULL THEN
    RAISE EXCEPTION 'expenses verify failed: table missing';
  END IF;
  IF has_table_privilege('authenticated', 'public.operating_expenses', 'DELETE') THEN
    RAISE EXCEPTION 'expenses verify failed: delete grant present';
  END IF;
  IF (SELECT count(*) FROM public.operating_expenses) <> 0
     OR (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'expenses verify failed: business counts changed';
  END IF;
END;
$$;

COMMIT;

SELECT 'expenses_apply_and_verify' AS check_name, 'passed' AS actual, 'passed' AS expected;
```

## expenses-verify.sql

```sql
-- EXPENSES VERIFY — READ ONLY
-- Stop if any expected value fails.

SELECT 'operating_expenses_exists' AS check_name,
       (to_regclass('public.operating_expenses') IS NOT NULL)::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'rls_enabled',
       (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.operating_expenses'::regclass),
       'true'
UNION ALL
SELECT 'select_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'SELECT')::text, 'true'
UNION ALL
SELECT 'insert_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'INSERT')::text, 'true'
UNION ALL
SELECT 'update_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'UPDATE')::text, 'true'
UNION ALL
SELECT 'delete_auth', has_table_privilege('authenticated', 'public.operating_expenses', 'DELETE')::text, 'false'
UNION ALL
SELECT 'anon_select', has_table_privilege('anon', 'public.operating_expenses', 'SELECT')::text, 'false'
UNION ALL
SELECT 'delete_policy_absent',
       (NOT exists(
         SELECT 1 FROM pg_policy
         WHERE polrelid = 'public.operating_expenses'::regclass
           AND polname = 'operating_expenses_delete_own'
       ))::text,
       'true'
UNION ALL
SELECT 'expense_rows', (SELECT count(*)::text FROM public.operating_expenses), '0'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## record-expenses-migration.sql

```sql
-- Run ONLY after expenses-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261224140000', 'operating_expenses_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224140000';
```

## expenses-rollback.sql

```sql
-- EXPENSES ROLLBACK
-- Blocks DROP when business expense rows exist. Does not delete leases, tenants, vendors, or service requests.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.operating_expenses) THEN
    RAISE EXCEPTION 'rollback blocked: operating_expenses contains business records';
  END IF;
END;
$$;

DROP POLICY IF EXISTS operating_expenses_delete_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_update_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_insert_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_select_own ON public.operating_expenses;
DROP TABLE IF EXISTS public.operating_expenses;

COMMIT;

SELECT (to_regclass('public.operating_expenses') IS NULL) AS operating_expenses_dropped;
```

## unrecord-expenses-migration.sql

```sql
-- Run ONLY if expenses were rolled back after record-expenses-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261224140000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224140000';
```

## invoice-storage-preflight.sql

```sql
-- INVOICE STORAGE PREFLIGHT — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Independent of lease persist. Does not delete Storage objects.

SELECT 'invoice_bucket_exists' AS check_name,
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports')::text AS actual,
       'false' AS expected
UNION ALL
SELECT 'lease_bucket_exists',
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-lease-imports')::text,
       'true'
UNION ALL
SELECT 'invoice_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224150000')::text,
       'false'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## invoice-storage-apply.sql

```sql
-- INVOICE STORAGE APPLY
-- Target: ynpdtbgmbunntckqmcaf only.
-- Private invoice drafts. Owner folder = auth.uid(). No public read.
-- Does not send files to an external AI provider. Does not delete existing Storage objects.

BEGIN;

INSERT INTO storage.buckets (id, name, public)
VALUES ('ai-invoice-imports', 'ai-invoice-imports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS ai_invoice_imports_select_own ON storage.objects;
CREATE POLICY ai_invoice_imports_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_insert_own ON storage.objects;
CREATE POLICY ai_invoice_imports_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_update_own ON storage.objects;
CREATE POLICY ai_invoice_imports_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_delete_own ON storage.objects;

COMMIT;
```

## invoice-storage-verify.sql

```sql
-- INVOICE STORAGE VERIFY — READ ONLY
-- Stop if any expected value fails. Does not list business documents.

SELECT 'invoice_bucket_exists' AS check_name,
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'invoice_bucket_private',
       (SELECT (NOT public)::text FROM storage.buckets WHERE id = 'ai-invoice-imports'),
       'true'
UNION ALL
SELECT 'select_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_select_own')::text,
       'true'
UNION ALL
SELECT 'insert_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_insert_own')::text,
       'true'
UNION ALL
SELECT 'update_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_update_own')::text,
       'true'
UNION ALL
SELECT 'delete_policy_absent',
       (NOT exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_delete_own'))::text,
       'true'
UNION ALL
SELECT 'invoice_objects',
       (SELECT count(*)::text FROM storage.objects WHERE bucket_id = 'ai-invoice-imports'),
       '0'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
```

## record-invoice-storage-migration.sql

```sql
-- Run ONLY after invoice-storage-verify.sql passes.

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261224150000', 'ai_invoice_imports_storage_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224150000';
```

## invoice-storage-rollback.sql

```sql
-- INVOICE STORAGE ROLLBACK
-- Drops invoice policies only. Does not DELETE FROM storage.objects.
-- Blocks bucket removal when invoice objects exist.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'ai-invoice-imports') THEN
    RAISE EXCEPTION 'rollback blocked: ai-invoice-imports contains stored drafts';
  END IF;
END;
$$;

DROP POLICY IF EXISTS ai_invoice_imports_delete_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_update_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_insert_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_select_own ON storage.objects;

DELETE FROM storage.buckets
WHERE id = 'ai-invoice-imports'
  AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'ai-invoice-imports');

COMMIT;

SELECT exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports') AS invoice_bucket_exists;
```

## unrecord-invoice-storage-migration.sql

```sql
-- Run ONLY if invoice storage was rolled back after record-invoice-storage-migration.sql was applied.

BEGIN;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261224150000';

COMMIT;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261224150000';
```
