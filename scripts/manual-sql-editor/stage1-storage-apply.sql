-- STAGE 1 APPLY — Storage policy helper — atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only. Run as a single script in SQL Editor.
-- Prerequisite: stage1-storage-preflight.sql passed (point export verified; counts baseline saved).

BEGIN;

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

COMMIT;