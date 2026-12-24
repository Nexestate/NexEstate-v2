-- HELD. Do not apply without owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Permanent append-only rental history. Does not modify existing leases/tenants/units.
-- Direct client INSERT is revoked. Only SECURITY DEFINER persist RPCs write rows.
-- UPDATE, DELETE, and TRUNCATE are blocked.
-- STAGE 2 APPLY — lease_rental_history — atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only.
-- RLS: brokers read own rows (manager_id = auth.uid()). Platform admins use existing public.is_admin()
-- (admin/superadmin, ban-aware) — same gate as leases "Admins full access leases". No broker cross-account read.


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

