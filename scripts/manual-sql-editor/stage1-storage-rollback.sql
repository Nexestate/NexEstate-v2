-- STAGE 1 ROLLBACK — Storage policy helper — atomic transaction
-- Target: ynpdtbgmbunntckqmcaf only.
-- If you recorded the migration version, run unrecord-stage1-migration.sql after successful rollback.

BEGIN;

DROP POLICY IF EXISTS broker_public_media_public_read ON storage.objects;
CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND (
      EXISTS (
        SELECT 1 FROM public.broker_public_profiles bpp
        WHERE bpp.user_id = public.broker_public_media_user_id(name) AND bpp.is_published = true
      )
      OR EXISTS (
        SELECT 1 FROM public.agency_public_profiles ap
        WHERE ap.owner_user_id = public.broker_public_media_user_id(name) AND ap.is_published = true
      )
    )
  );

REVOKE ALL ON FUNCTION public.broker_or_agency_media_is_public(text) FROM PUBLIC;
DROP FUNCTION IF EXISTS public.broker_or_agency_media_is_public(text);

COMMIT;