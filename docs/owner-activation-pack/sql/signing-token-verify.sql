SELECT (SELECT count(*)=3 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND (proname='create_broker_signing_link' OR has_function_privilege('anon',oid,'EXECUTE'))) AS token_guards_ok;
