-- HELD. Do not apply without owner approval, verified backup, and isolated restore.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Identification is auth.uid() plus an explicit tenants.auth_user_id link.
-- No email matching. No bulk auto-link.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users (id);

CREATE INDEX IF NOT EXISTS tenants_auth_user_id_idx
  ON public.tenants (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.tenant_ids_for_auth_user()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id
  FROM public.tenants t
  WHERE t.auth_user_id = (SELECT auth.uid())
    AND (SELECT auth.uid()) IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.tenant_portal_snapshot_for_auth_user()
RETURNS TABLE (
  tenant_id uuid,
  full_name text,
  property_id uuid,
  unit_id uuid,
  tenant_type text,
  property_title text,
  unit_label text,
  monthly_rent numeric,
  end_date date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    t.id,
    t.full_name,
    COALESCE(l.property_id, u.property_id),
    COALESCE(l.unit_id, t.unit_id),
    t.tenant_type::text,
    p.title,
    COALESCE(u.unit_name, u.unit_number),
    l.monthly_rent,
    l.end_date::date
  FROM public.tenants t
  LEFT JOIN public.leases l ON l.tenant_id = t.id
  LEFT JOIN public.property_units u ON u.id = COALESCE(l.unit_id, t.unit_id)
  LEFT JOIN public.properties p ON p.id = COALESCE(l.property_id, u.property_id)
  WHERE t.id IN (SELECT public.tenant_ids_for_auth_user());
$$;

REVOKE ALL ON FUNCTION public.tenant_ids_for_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_ids_for_auth_user() FROM anon;
REVOKE ALL ON FUNCTION public.tenant_portal_snapshot_for_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_portal_snapshot_for_auth_user() FROM anon;
GRANT EXECUTE ON FUNCTION public.tenant_ids_for_auth_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_portal_snapshot_for_auth_user() TO authenticated;

DROP POLICY IF EXISTS tenants_select_self ON public.tenants;
CREATE POLICY tenants_select_self ON public.tenants
  FOR SELECT TO authenticated
  USING (id IN (SELECT public.tenant_ids_for_auth_user()));

DROP POLICY IF EXISTS leases_select_tenant ON public.leases;
CREATE POLICY leases_select_tenant ON public.leases
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.tenant_ids_for_auth_user()));

-- Rollback must not restore email-based tenant matching.
-- Safe rollback:
--   DROP POLICY tenants_select_self / leases_select_tenant if they were added by this file.
--   Replace tenant_ids_for_auth_user with a function that returns no rows:
--     CREATE OR REPLACE FUNCTION public.tenant_ids_for_auth_user()
--     RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
--     SET search_path = public, pg_temp AS $$ SELECT NULL::uuid WHERE false; $$;
--   REVOKE EXECUTE ON tenant_portal_snapshot_for_auth_user FROM authenticated.
