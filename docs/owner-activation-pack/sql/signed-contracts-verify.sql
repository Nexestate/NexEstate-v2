SELECT (SELECT count(*)=6 FROM pg_policies WHERE permissive='RESTRICTIVE' AND
    ((schemaname='storage' AND tablename='objects' AND policyname='nex_signed_storage_only')
    OR (schemaname='public' AND tablename='signing_links' AND policyname IN
    ('nex_signed_no_anon','nex_signed_read','nex_signed_insert','nex_signed_update','nex_signed_delete')))) AND EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
     AND policyname='nex_signed_update' AND qual LIKE '%opened%' AND qual NOT LIKE '%revoked%'
     AND with_check LIKE '%signed_document_url IS NULL%' AND with_check LIKE '%revoked%' AND with_check LIKE '%declined%')
   AND (SELECT (SELECT count(*)=3 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND (proname='create_broker_signing_link' OR prosrc LIKE '%opened%')
   AND (proname <> 'get_signing_link_public_by_token' OR
        position('sl.status IN (''pending'',''sent'',''opened'',''signed'')' in prosrc)>0)
   AND (proname <> 'complete_signing_by_token' OR
        position('status IN (''pending'', ''sent'', ''opened'')' in prosrc)>0
        AND prosrc LIKE '%signed_at IS NULL%' AND prosrc LIKE '%expires_at > NOW()%')
   AND prosrc NOT LIKE '%cancelled%'
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND (CASE WHEN proname='create_broker_signing_link' THEN prosrc LIKE '%extensions.gen_random_bytes(16)%' AND NOT has_function_privilege('anon',oid,'EXECUTE') ELSE has_function_privilege('anon',oid,'EXECUTE') END))) AS guards_ok,
    EXISTS (SELECT 1 FROM storage.buckets WHERE id='signed-contracts' AND public IS FALSE
      AND allowed_mime_types=ARRAY['application/pdf'] AND file_size_limit=10485760) AS bucket_ready,
    NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='get_signing_link_by_token'
      AND (has_function_privilege('anon',oid,'EXECUTE') OR has_function_privilege('authenticated',oid,'EXECUTE'))) AS legacy_denied;
