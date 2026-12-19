-- HELD. Do not apply without owner approval, verified backup, and isolated restore.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Focused Storage fix. Does not restore table DML/SELECT on profile tables.
--
-- Live cause, rechecked 19.12.2026:
--   storage.objects policy broker_public_media_public_read still SELECTs
--   public.broker_public_profiles / agency_public_profiles.
--   authenticated ACL on broker_public_profiles is Dxtm (no SELECT).
--   Postgres raises 42501 while evaluating Storage policies, so
--   ai-lease-imports upload/download fail even for ASCII original.pdf.
--
-- The earlier held file 20261219120000_storage_profile_select_held.sql also
-- GRANTs SELECT/INSERT/UPDATE/DELETE on the profile tables. That DML restore
-- is not required to evaluate the Storage policy. Broker profile editing
-- currently reads/writes broker_public_profiles directly and may need a
-- separate, narrower GRANT after backup. This file does not grant table DML.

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

-- Rollback:
-- Recreate the previous policy body that queries the tables directly.
-- REVOKE EXECUTE on public.broker_or_agency_media_is_public(text).
-- DROP FUNCTION public.broker_or_agency_media_is_public(text);
