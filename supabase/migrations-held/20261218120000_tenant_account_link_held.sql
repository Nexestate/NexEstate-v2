-- HELD until local RLS tests and a verified backup pass.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Identification: auth.uid() plus a verified account link.
-- Confirmed auth email is a compatibility fallback only when:
--   1) auth_user_id is empty
--   2) auth email is confirmed
--   3) matching unlinked tenant rows share one normalized full_name
-- Duplicate or mismatched identities return no rows.
-- This migration does not write auth_user_id and does not bulk-link accounts.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users (id);

CREATE INDEX IF NOT EXISTS tenants_auth_user_id_idx
  ON public.tenants (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.tenant_ids_for_auth_user()
RETURNS SETOF uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  confirmed_email text;
  linked_count integer;
  email_name_count integer;
BEGIN
  IF uid IS NULL THEN
    RETURN;
  END IF;

  SELECT lower(trim(u.email))
    INTO confirmed_email
  FROM auth.users u
  WHERE u.id = uid
    AND u.email_confirmed_at IS NOT NULL
    AND u.email IS NOT NULL;

  RETURN QUERY
  SELECT t.id
  FROM public.tenants t
  WHERE t.auth_user_id = uid;

  GET DIAGNOSTICS linked_count = ROW_COUNT;
  IF linked_count > 0 THEN
    RETURN;
  END IF;

  IF confirmed_email IS NULL THEN
    RETURN;
  END IF;

  SELECT count(DISTINCT lower(trim(coalesce(t.full_name, ''))))
    INTO email_name_count
  FROM public.tenants t
  WHERE t.auth_user_id IS NULL
    AND t.email IS NOT NULL
    AND lower(trim(t.email)) = confirmed_email;

  IF email_name_count <> 1 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT t.id
  FROM public.tenants t
  WHERE t.auth_user_id IS NULL
    AND t.email IS NOT NULL
    AND lower(trim(t.email)) = confirmed_email;
END;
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
