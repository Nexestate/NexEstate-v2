SELECT (SELECT count(*)=2 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND has_function_privilege('anon',oid,'EXECUTE')) AS token_guards_ok;
