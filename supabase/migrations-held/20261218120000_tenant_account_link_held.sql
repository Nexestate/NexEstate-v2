-- HELD: do not apply to Production without a separate owner approval.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Links tenant rows to a verified auth user. Confirmed auth email is a compatibility
-- fallback only when auth_user_id is empty. A tenant may belong to several properties.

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
  INNER JOIN auth.users u ON u.id = (SELECT auth.uid())
  WHERE u.email_confirmed_at IS NOT NULL
    AND (
      t.auth_user_id = u.id
      OR (
        t.auth_user_id IS NULL
        AND t.email IS NOT NULL
        AND u.email IS NOT NULL
        AND lower(trim(t.email)) = lower(trim(u.email))
      )
    );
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
    t.property_id,
    t.unit_id,
    t.tenant_type::text,
    p.title,
    COALESCE(u.unit_name, u.unit_number),
    l.monthly_rent,
    l.end_date::date
  FROM public.tenants t
  LEFT JOIN public.leases l ON l.tenant_id = t.id
  LEFT JOIN public.properties p ON p.id = COALESCE(l.property_id, t.property_id)
  LEFT JOIN public.property_units u ON u.id = COALESCE(l.unit_id, t.unit_id)
  WHERE t.id IN (SELECT public.tenant_ids_for_auth_user());
$$;

REVOKE ALL ON FUNCTION public.tenant_ids_for_auth_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_portal_snapshot_for_auth_user() FROM PUBLIC;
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

DROP POLICY IF EXISTS tenant_message_recipients_self_read ON public.tenant_message_recipients;
CREATE POLICY tenant_message_recipients_self_read ON public.tenant_message_recipients
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.tenant_ids_for_auth_user()));

DROP POLICY IF EXISTS tenant_message_batches_self_read ON public.tenant_message_batches;
CREATE POLICY tenant_message_batches_self_read ON public.tenant_message_batches
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tenant_message_recipients r
      WHERE r.batch_id = tenant_message_batches.id
        AND r.tenant_id IN (SELECT public.tenant_ids_for_auth_user())
    )
  );
