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
