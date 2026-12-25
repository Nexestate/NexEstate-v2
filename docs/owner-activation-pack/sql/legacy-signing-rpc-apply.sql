-- HELD. Production inherited EXECUTE via PUBLIC. The minimal lookup remains available.
BEGIN;
DO $guard$
BEGIN
  IF to_regprocedure('public.get_signing_link_public_by_token(text)') IS NULL
     OR NOT has_function_privilege('anon','public.get_signing_link_public_by_token(text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.get_signing_link_public_by_token(text)','EXECUTE')
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_by_token(text)'::regprocedure
         AND proretset AND prorettype='public.signing_links'::regtype AND prosecdef
         AND proconfig=ARRAY['search_path=public']
         AND btrim(replace(prosrc,chr(13),''),chr(10)||' ')=$expected$SELECT * FROM signing_links
  WHERE token = p_token
    AND (expires_at IS NULL OR expires_at > NOW())
    AND status <> 'expired';$expected$
         AND has_function_privilege('anon',oid,'EXECUTE') AND has_function_privilege('authenticated',oid,'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace
           AND proname='get_signing_link_by_token' AND oid <> 'public.get_signing_link_by_token(text)'::regprocedure)
  THEN RAISE EXCEPTION 'Unexpected signing RPCs'; END IF;
END $guard$;
REVOKE EXECUTE ON FUNCTION public.get_signing_link_by_token(text) FROM PUBLIC, anon, authenticated;
DO $verify$
BEGIN
  IF has_function_privilege('anon','public.get_signing_link_by_token(text)','EXECUTE')
     OR has_function_privilege('authenticated','public.get_signing_link_by_token(text)','EXECUTE')
  THEN RAISE EXCEPTION 'Inherited full-row RPC access remains'; END IF;
END $verify$;
COMMIT;
