-- HELD. Do not apply without owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Permanent rental history for lease import. Does not modify existing leases/tenants/units.

CREATE TABLE IF NOT EXISTS public.lease_rental_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES public.profiles(id),
  property_id uuid REFERENCES public.properties(id),
  unit_id uuid REFERENCES public.property_units(id),
  lease_id uuid REFERENCES public.leases(id),
  tenant_id uuid REFERENCES public.tenants(id),
  previous_lease_id uuid REFERENCES public.leases(id),
  previous_tenant_id uuid REFERENCES public.tenants(id),
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  document_ref text,
  effective_date date,
  actor_user_id uuid,
  approved_by_user_id uuid,
  reason text,
  notes text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (manager_id, idempotency_key)
);

ALTER TABLE public.lease_rental_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
CREATE POLICY lease_rental_history_select_own ON public.lease_rental_history
  FOR SELECT TO authenticated
  USING (manager_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;
CREATE POLICY lease_rental_history_insert_own ON public.lease_rental_history
  FOR INSERT TO authenticated
  WITH CHECK (manager_id = (SELECT auth.uid()));

REVOKE ALL ON public.lease_rental_history FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.lease_rental_history TO authenticated;

-- Rollback:
-- DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;
-- DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
-- DROP TABLE IF EXISTS public.lease_rental_history;
