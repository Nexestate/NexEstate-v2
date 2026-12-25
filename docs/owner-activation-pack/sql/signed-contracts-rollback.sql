-- Only before bucket creation. Never remove safeguards from a live bucket.
BEGIN;
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts')
    OR EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='signed-contracts')
  THEN RAISE EXCEPTION 'Live bucket. Keep isolation and review incident separately'; END IF;
END $guard$;
DROP POLICY nex_signed_storage_only ON storage.objects;
DROP POLICY nex_signed_no_anon ON public.signing_links;
DROP POLICY nex_signed_read ON public.signing_links;
DROP POLICY nex_signed_insert ON public.signing_links;
DROP POLICY nex_signed_update ON public.signing_links;
DROP POLICY nex_signed_delete ON public.signing_links;
COMMIT;
