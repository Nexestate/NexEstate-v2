SELECT (SELECT count(*)=3 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND (proname='create_broker_signing_link' OR prosrc LIKE '%opened%')
   AND (proname <> 'get_signing_link_public_by_token' OR
        position('sl.status IN (''pending'',''sent'',''opened'',''signed'')' in prosrc)>0)
   AND (proname <> 'complete_signing_by_token' OR
        position('status IN (''pending'', ''sent'', ''opened'')' in prosrc)>0
        AND prosrc LIKE '%signed_at IS NULL%' AND prosrc LIKE '%expires_at > NOW()%')
   AND prosrc NOT LIKE '%cancelled%'
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND (CASE WHEN proname='create_broker_signing_link' THEN prosrc LIKE '%extensions.gen_random_bytes(16)%' AND NOT has_function_privilege('anon',oid,'EXECUTE') ELSE has_function_privilege('anon',oid,'EXECUTE') END)) AS token_guards_ok;
