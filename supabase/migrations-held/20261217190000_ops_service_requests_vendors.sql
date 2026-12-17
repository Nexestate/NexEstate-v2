-- OPS tenant functional — service_requests + vendors (HELD — NexEstate ynpdtbgmbunntckqmcaf only when approved).
-- Broker/owner/co-manager via property ownership or share; tenants scope to own rows by profile email match.

CREATE TABLE IF NOT EXISTS public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  trade text,
  phone text,
  rating numeric(3, 2) CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5)),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendors_created_by ON public.vendors (created_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.property_units(id) ON DELETE SET NULL,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scheduled', 'done', 'cancelled')),
  assignee uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  notes text,
  cost numeric(12, 2) CHECK (cost IS NULL OR cost >= 0),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_requests_property ON public.service_requests (property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_requests_tenant ON public.service_requests (tenant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.tenant_ids_for_auth_user()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id
  FROM public.tenants t
  INNER JOIN public.profiles p ON p.id = auth.uid()
  WHERE t.email IS NOT NULL
    AND p.email IS NOT NULL
    AND lower(trim(t.email)) = lower(trim(p.email));
$$;

CREATE OR REPLACE FUNCTION public.can_read_property_ops(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.owns_property(p_property_id)
    OR public.has_property_share(p_property_id, 'view')
    OR public.is_admin();
$$;

CREATE OR REPLACE FUNCTION public.can_edit_property_ops(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.owns_property(p_property_id)
    OR public.has_property_share(p_property_id, 'edit')
    OR public.is_admin();
$$;

REVOKE ALL ON FUNCTION public.tenant_ids_for_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_property_ops(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_edit_property_ops(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tenant_ids_for_auth_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_property_ops(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_property_ops(uuid) TO authenticated;

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vendors_select ON public.vendors;
DROP POLICY IF EXISTS vendors_insert ON public.vendors;
DROP POLICY IF EXISTS vendors_update ON public.vendors;
DROP POLICY IF EXISTS vendors_delete ON public.vendors;

CREATE POLICY vendors_select ON public.vendors
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.service_requests sr
      WHERE sr.vendor_id = vendors.id
        AND public.can_read_property_ops(sr.property_id)
    )
  );

CREATE POLICY vendors_insert ON public.vendors
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() OR public.is_admin());

CREATE POLICY vendors_update ON public.vendors
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR public.is_admin())
  WITH CHECK (created_by = auth.uid() OR public.is_admin());

CREATE POLICY vendors_delete ON public.vendors
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS service_requests_select ON public.service_requests;
DROP POLICY IF EXISTS service_requests_insert_manager ON public.service_requests;
DROP POLICY IF EXISTS service_requests_insert_tenant ON public.service_requests;
DROP POLICY IF EXISTS service_requests_update ON public.service_requests;

CREATE POLICY service_requests_select ON public.service_requests
  FOR SELECT TO authenticated
  USING (
    public.can_read_property_ops(property_id)
    OR tenant_id IN (SELECT public.tenant_ids_for_auth_user())
  );

CREATE POLICY service_requests_insert_manager ON public.service_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND public.can_edit_property_ops(property_id)
    AND (tenant_id IS NULL OR public.can_edit_property_ops(property_id))
  );

CREATE POLICY service_requests_insert_tenant ON public.service_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND tenant_id IS NOT NULL
    AND tenant_id IN (SELECT public.tenant_ids_for_auth_user())
  );

CREATE POLICY service_requests_update ON public.service_requests
  FOR UPDATE TO authenticated
  USING (public.can_edit_property_ops(property_id))
  WITH CHECK (public.can_edit_property_ops(property_id));

GRANT SELECT, INSERT, UPDATE ON public.service_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendors TO authenticated;