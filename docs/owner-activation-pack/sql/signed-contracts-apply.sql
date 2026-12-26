-- HELD. Separate approval. Protect the bucket BEFORE provisioning it using the Storage API.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
  IF EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.signing_links'::regclass AND NOT tgisinternal)
  THEN RAISE EXCEPTION 'Unexpected signing_links trigger'; END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.signing_links'::regclass AND contype='u'
      AND pg_get_constraintdef(oid)='UNIQUE (token)') THEN RAISE EXCEPTION 'Missing signing_links token uniqueness'; END IF;
  IF EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
      AND policyname LIKE 'nex_signed_%') THEN RAISE EXCEPTION 'Existing signing isolation policies'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass) THEN RAISE EXCEPTION 'Storage RLS or ban gate differs from preflight — NOT (SELECT relrowsecurity FROM pg_class WHERE oid=''storage.objects''::regclass)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname='ban_gate_authenticated_storage_objects' AND permissive='RESTRICTIVE'
       AND cmd='ALL' AND roles::text='{authenticated}'
       AND qual LIKE '%auth_uid_not_banned()%' AND with_check LIKE '%auth_uid_not_banned()%') THEN RAISE EXCEPTION 'Storage RLS or ban gate differs from preflight — NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=''storage'' AND tablename=''objects'''; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolbypassrls OR rolsuper)) THEN RAISE EXCEPTION 'Storage RLS or ban gate differs from preflight — EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN (''anon'',''authenticated'') AND (rolbypassrls OR rolsuper))'; END IF;
  IF (SELECT count(*) FROM pg_proc WHERE oid IN ('public.auth_uid_not_banned()'::regprocedure,
      'public.is_admin()'::regprocedure,'public.owns_property(uuid)'::regprocedure,
      'public.has_property_share(uuid,text)'::regprocedure) AND prosecdef
      AND has_function_privilege('authenticated',oid,'EXECUTE')) <> 4 THEN RAISE EXCEPTION 'Authorization helpers differ from preflight — (SELECT count(*) FROM pg_proc WHERE oid IN (''public.auth_uid_not_banned()''::regprocedure,'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
       AND policyname='ban_gate_authenticated_signing_links' AND permissive='RESTRICTIVE' AND cmd='ALL') THEN RAISE EXCEPTION 'Signing prerequisites differ from reviewed production — NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=''public'' AND tablename=''signing_links'''; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.create_broker_signing_link(jsonb)'::regprocedure
          AND prosrc LIKE '%require_active_user()%' AND prosrc LIKE '%draft-%'
          AND prosrc LIKE '%extensions.gen_random_bytes(16)%') THEN RAISE EXCEPTION 'Signing prerequisites differ from reviewed production — NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=''public.create_broker_signing_link(jsonb)''::regprocedure'; END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname IN ('Authenticated upload signed contracts','Authenticated read signed contracts')) <> 2 THEN RAISE EXCEPTION 'Signing prerequisites differ from reviewed production — (SELECT count(*) FROM pg_policies WHERE schemaname=''storage'' AND tablename=''objects'''; END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts') THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — EXISTS (SELECT 1 FROM storage.buckets WHERE id=''signed-contracts'')'; END IF;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='signed-contracts') THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id=''signed-contracts'')'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.signing_links'::regclass) THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — NOT (SELECT relrowsecurity FROM pg_class WHERE oid=''public.signing_links''::regclass)'; END IF;
  IF EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NULL AND pdf_url IS NOT NULL) THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NULL AND pdf_url IS NOT NULL)'; END IF;
  IF (SELECT count(*) FROM public.signing_links WHERE signed_at IS NOT NULL) <> 1 THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — (SELECT count(*) FROM public.signing_links WHERE signed_at IS NOT NULL) <> 1'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NOT NULL AND status='signed' AND pdf_url IS NULL) THEN RAISE EXCEPTION 'Signing state differs from preflight. Review before provisioning — NOT EXISTS (SELECT 1 FROM public.signing_links WHERE signed_at IS NOT NULL AND status=''signed'' AND pdf_url IS NULL)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_public_by_token(text)'::regprocedure
        AND prosrc LIKE '%draft-%' AND prosrc LIKE '%sl.token = p_token%' AND prosrc NOT ILIKE '%pdf_url%'
        AND has_function_privilege('anon',oid,'EXECUTE') AND has_function_privilege('authenticated',oid,'EXECUTE')) THEN RAISE EXCEPTION 'Signing token RPCs differ from reviewed implementation — NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=''public.get_signing_link_public_by_token(text)''::regprocedure'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure
        AND prosrc LIKE '%draft-%' AND prosrc LIKE '%token = p_token%' AND prosrc LIKE '%expires_at%' AND prosrc LIKE '%pending%'
        AND has_function_privilege('anon',oid,'EXECUTE') AND has_function_privilege('authenticated',oid,'EXECUTE')) THEN RAISE EXCEPTION 'Signing token RPCs differ from reviewed implementation — NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=''public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)''::regprocedure'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls) THEN RAISE EXCEPTION 'Review public signing RPCs and legacy full-row grants first — NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=''service_role'' AND rolbypassrls)'; END IF;
  IF to_regprocedure('public.get_signing_link_public_by_token(text)') IS NULL THEN RAISE EXCEPTION 'Review public signing RPCs and legacy full-row grants first — to_regprocedure(''public.get_signing_link_public_by_token(text)'') IS NULL'; END IF;
  IF to_regprocedure('public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)') IS NULL THEN RAISE EXCEPTION 'Review public signing RPCs and legacy full-row grants first — to_regprocedure(''public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'') IS NULL'; END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace
       AND proname='get_signing_link_by_token'
       AND (has_function_privilege('anon',oid,'EXECUTE') OR has_function_privilege('authenticated',oid,'EXECUTE'))) THEN RAISE EXCEPTION 'Review public signing RPCs and legacy full-row grants first — EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace=''public''::regnamespace'; END IF;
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
    AND signed_at IS NULL AND status IN ('pending','sent') AND pdf_url IS NULL AND signed_document_url IS NULL AND signature_data IS NULL
    AND (broker_id=auth.uid() OR public.is_admin()));
CREATE POLICY nex_signed_update ON public.signing_links AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status IN ('pending','sent','opened') AND (broker_id=auth.uid() OR public.is_admin()))
  WITH CHECK (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status IN ('pending','sent','opened','declined','expired','revoked') AND pdf_url IS NULL AND signed_document_url IS NULL AND signature_data IS NULL
    AND (broker_id=auth.uid() OR public.is_admin()));
CREATE POLICY nex_signed_delete ON public.signing_links AS RESTRICTIVE FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL AND auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true' AND public.auth_uid_not_banned()
    AND signed_at IS NULL AND status <> 'signed' AND (broker_id=auth.uid() OR public.is_admin()));
DO $verify$
BEGIN
  IF (SELECT count(*) FROM pg_policies WHERE permissive='RESTRICTIVE' AND
    ((schemaname='storage' AND tablename='objects' AND policyname='nex_signed_storage_only')
     OR (schemaname='public' AND tablename='signing_links' AND policyname IN
     ('nex_signed_no_anon','nex_signed_read','nex_signed_insert','nex_signed_update','nex_signed_delete')))) <> 6 THEN RAISE EXCEPTION 'Signing guard verification failed — (SELECT count(*) FROM pg_policies WHERE permissive=''RESTRICTIVE'' AND'; END IF;
END $verify$;
COMMIT;

SELECT (SELECT count(*)=6 FROM pg_policies WHERE permissive='RESTRICTIVE' AND
    ((schemaname='storage' AND tablename='objects' AND policyname='nex_signed_storage_only')
    OR (schemaname='public' AND tablename='signing_links' AND policyname IN
    ('nex_signed_no_anon','nex_signed_read','nex_signed_insert','nex_signed_update','nex_signed_delete')))) AND (SELECT (SELECT count(*)=3 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND (proname='create_broker_signing_link' OR prosrc LIKE '%opened%')
   AND prosrc NOT LIKE '%cancelled%'
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND (CASE WHEN proname='create_broker_signing_link' THEN prosrc LIKE '%extensions.gen_random_bytes(16)%' AND NOT has_function_privilege('anon',oid,'EXECUTE') ELSE has_function_privilege('anon',oid,'EXECUTE') END))) AS guards_ok,
    EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts' AND public IS FALSE
      AND allowed_mime_types=ARRAY['application/pdf'] AND file_size_limit=10485760) AS bucket_ready,
    NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='get_signing_link_by_token'
      AND (has_function_privilege('anon',oid,'EXECUTE') OR has_function_privilege('authenticated',oid,'EXECUTE'))) AS legacy_denied;
