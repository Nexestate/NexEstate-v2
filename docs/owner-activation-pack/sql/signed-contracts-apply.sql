-- HELD. Separate approval. Protect the bucket BEFORE provisioning it using the Storage API.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname='ban_gate_authenticated_storage_objects' AND permissive='RESTRICTIVE'
       AND cmd='ALL' AND roles::text='{authenticated}'
       AND qual LIKE '%auth_uid_not_banned()%' AND with_check LIKE '%auth_uid_not_banned()%')
     OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolbypassrls OR rolsuper))
  THEN RAISE EXCEPTION 'Storage RLS or ban gate differs from preflight'; END IF;
  IF (SELECT count(*) FROM pg_proc WHERE oid IN ('public.auth_uid_not_banned()'::regprocedure,
      'public.is_admin()'::regprocedure,'public.owns_property(uuid)'::regprocedure,
      'public.has_property_share(uuid,text)'::regprocedure) AND prosecdef
      AND has_function_privilege('authenticated',oid,'EXECUTE')) <> 4
  THEN RAISE EXCEPTION 'Authorization helpers differ from preflight'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
       AND policyname='ban_gate_authenticated_signing_links' AND permissive='RESTRICTIVE' AND cmd='ALL')
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.create_broker_signing_link(jsonb)'::regprocedure
          AND prosrc LIKE '%require_active_user()%' AND prosrc LIKE '%draft-%'
          AND prosrc LIKE '%extensions.gen_random_bytes(16)%')
     OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname IN ('Authenticated upload signed contracts','Authenticated read signed contracts')) <> 2
  THEN RAISE EXCEPTION 'Signing prerequisites differ from reviewed production'; END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts')
     OR EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='signed-contracts')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.signing_links'::regclass)
     OR EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NULL AND pdf_url IS NOT NULL)
     OR (SELECT count(*) FROM public.signing_links WHERE signed_at IS NOT NULL) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NOT NULL AND status='signed' AND pdf_url IS NULL)
  THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_public_by_token(text)'::regprocedure
        AND prosrc LIKE '%draft-%' AND prosrc LIKE '%sl.token = p_token%' AND prosrc NOT ILIKE '%pdf_url%'
        AND has_function_privilege('anon',oid,'EXECUTE') AND has_function_privilege('authenticated',oid,'EXECUTE'))
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure
        AND prosrc LIKE '%draft-%' AND prosrc LIKE '%token = p_token%' AND prosrc LIKE '%expires_at%' AND prosrc LIKE '%pending%'
        AND has_function_privilege('anon',oid,'EXECUTE') AND has_function_privilege('authenticated',oid,'EXECUTE'))
  THEN RAISE EXCEPTION 'Signing token RPCs differ from reviewed implementation'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls)
     OR to_regprocedure('public.get_signing_link_public_by_token(text)') IS NULL
     OR to_regprocedure('public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)') IS NULL
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace
       AND proname='get_signing_link_by_token'
       AND (has_function_privilege('anon',oid,'EXECUTE') OR has_function_privilege('authenticated',oid,'EXECUTE')))
  THEN RAISE EXCEPTION 'Review public signing RPCs and legacy full-row grants first'; END IF;
END $guard$;
-- Edge uses service_role. No direct client upload, listing, signing or replacement.
CREATE POLICY nex_signed_storage_only ON storage.objects AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'signed-contracts') WITH CHECK (bucket_id <> 'signed-contracts');
-- Prevent clients from setting a trusted PDF pointer or completing a signature directly.
CREATE POLICY nex_signed_no_anon ON public.signing_links AS RESTRICTIVE FOR ALL TO anon
  USING (false) WITH CHECK (false);
CREATE POLICY nex_signed_read ON public.signing_links AS RESTRICTIVE FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true'
    AND public.auth_uid_not_banned() AND (broker_id=auth.uid() OR public.is_admin()));
CREATE POLICY nex_signed_insert ON public.signing_links AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status <> 'signed' AND pdf_url IS NULL AND signature_data IS NULL
    AND (broker_id=auth.uid() OR public.is_admin()));
CREATE POLICY nex_signed_update ON public.signing_links AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status <> 'signed' AND (broker_id=auth.uid() OR public.is_admin()))
  WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status <> 'signed' AND pdf_url IS NULL AND signature_data IS NULL
    AND (broker_id=auth.uid() OR public.is_admin()));
CREATE POLICY nex_signed_delete ON public.signing_links AS RESTRICTIVE FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status <> 'signed' AND (broker_id=auth.uid() OR public.is_admin()));
DO $verify$
BEGIN
  IF (SELECT count(*) FROM pg_policies WHERE permissive='RESTRICTIVE' AND
    ((schemaname='storage' AND tablename='objects' AND policyname='nex_signed_storage_only')
     OR (schemaname='public' AND tablename='signing_links' AND policyname IN
     ('nex_signed_no_anon','nex_signed_read','nex_signed_insert','nex_signed_update','nex_signed_delete')))) <> 6
  THEN RAISE EXCEPTION 'Signing guard verification failed'; END IF;
END $verify$;
COMMIT;

SELECT (SELECT count(*)=6 FROM pg_policies WHERE permissive='RESTRICTIVE' AND
    ((schemaname='storage' AND tablename='objects' AND policyname='nex_signed_storage_only')
    OR (schemaname='public' AND tablename='signing_links' AND policyname IN
    ('nex_signed_no_anon','nex_signed_read','nex_signed_insert','nex_signed_update','nex_signed_delete')))) AS guards_ok,
    EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts' AND public IS FALSE
      AND allowed_mime_types=ARRAY['application/pdf'] AND file_size_limit=10485760) AS bucket_ready,
    NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='get_signing_link_by_token'
      AND (has_function_privilege('anon',oid,'EXECUTE') OR has_function_privilege('authenticated',oid,'EXECUTE'))) AS legacy_denied;
