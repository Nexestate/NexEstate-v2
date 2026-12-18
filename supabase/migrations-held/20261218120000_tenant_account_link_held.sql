-- HELD: do not apply to Production without a separate owner approval.
-- Links a tenant row to a verified auth user. Email match remains a fallback only after confirmation.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users (id);

CREATE UNIQUE INDEX IF NOT EXISTS tenants_auth_user_id_uidx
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

REVOKE ALL ON FUNCTION public.tenant_ids_for_auth_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tenant_ids_for_auth_user() TO authenticated;
