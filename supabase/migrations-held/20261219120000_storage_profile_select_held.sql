-- HELD. Do not apply without owner approval, verified backup, and isolated restore.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Cause: storage.objects SELECT policy broker_public_media_public_read reads
-- public.broker_public_profiles / agency_public_profiles. authenticated currently
-- has no SELECT on those tables (ACL Dxtm). Postgres raises 42501 while evaluating
-- storage policies, so ai-lease-imports upload/download fail with HTTP 400 even
-- when the object path is ASCII original.pdf.
--
-- Preferred containment: SECURITY DEFINER helper so Storage policy evaluation
-- does not depend on table GRANTs. Also restore table DML for authenticated
-- because brokerPublicProfileService reads/writes the tables directly and RLS
-- already restricts rows to the owner.

CREATE OR REPLACE FUNCTION public.broker_or_agency_media_is_public(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.broker_public_profiles bpp
    WHERE bpp.user_id = public.broker_public_media_user_id(p_name)
      AND bpp.is_published = true
  )
  OR EXISTS (
    SELECT 1
    FROM public.agency_public_profiles ap
    WHERE ap.owner_user_id = public.broker_public_media_user_id(p_name)
      AND ap.is_published = true
  );
$$;

REVOKE ALL ON FUNCTION public.broker_or_agency_media_is_public(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.broker_or_agency_media_is_public(text) TO anon, authenticated;

DROP POLICY IF EXISTS broker_public_media_public_read ON storage.objects;
CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND public.broker_or_agency_media_is_public(name)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.broker_public_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agency_public_profiles TO authenticated;

-- Rollback:
-- Recreate the previous policy body that queries the tables directly.
-- REVOKE the helper EXECUTE.
-- Do not REVOKE table DML if the live profile editor depends on it.
