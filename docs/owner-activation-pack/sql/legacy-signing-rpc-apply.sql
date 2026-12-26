-- HELD. Production inherited EXECUTE via PUBLIC. The minimal lookup remains available.
BEGIN;
DO $guard$
BEGIN
  IF to_regprocedure('public.get_signing_link_by_token(text)') IS NULL THEN RAISE EXCEPTION 'Missing full lookup signature'; END IF;
  IF to_regprocedure('public.get_signing_link_public_by_token(text)') IS NULL THEN RAISE EXCEPTION 'Missing minimal lookup signature'; END IF;
  IF NOT has_function_privilege('anon','public.get_signing_link_by_token(text)','EXECUTE') THEN RAISE EXCEPTION 'public.get_signing_link_by_token(text) missing anon EXECUTE'; END IF;
  IF NOT has_function_privilege('anon','public.get_signing_link_public_by_token(text)','EXECUTE') THEN RAISE EXCEPTION 'public.get_signing_link_public_by_token(text) missing anon EXECUTE'; END IF;
  IF NOT has_function_privilege('authenticated','public.get_signing_link_by_token(text)','EXECUTE') THEN RAISE EXCEPTION 'public.get_signing_link_by_token(text) missing authenticated EXECUTE'; END IF;
  IF NOT has_function_privilege('authenticated','public.get_signing_link_public_by_token(text)','EXECUTE') THEN RAISE EXCEPTION 'public.get_signing_link_public_by_token(text) missing authenticated EXECUTE'; END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='get_signing_link_by_token' AND oid <> 'public.get_signing_link_by_token(text)'::regprocedure) THEN RAISE EXCEPTION 'Unexpected full lookup overload'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_by_token(text)'::regprocedure AND proretset AND prorettype='public.signing_links'::regtype) THEN RAISE EXCEPTION 'Full lookup mismatch: return type'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_by_token(text)'::regprocedure AND prosecdef) THEN RAISE EXCEPTION 'Full lookup mismatch: security definer'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_by_token(text)'::regprocedure AND proconfig=ARRAY['search_path=public']) THEN RAISE EXCEPTION 'Full lookup mismatch: search path'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.get_signing_link_by_token(text)'::regprocedure AND btrim(replace(prosrc,chr(13),''),E' \t\n')=btrim(replace($expected$SELECT * FROM signing_links
  WHERE token = p_token
    AND (expires_at IS NULL OR expires_at > NOW())
    AND status <> 'expired';$expected$,chr(13),''),E' \t\n')) THEN RAISE EXCEPTION 'Full lookup mismatch: body'; END IF;
END $guard$;
REVOKE EXECUTE ON FUNCTION public.get_signing_link_by_token(text) FROM PUBLIC, anon, authenticated;
DO $verify$
BEGIN
  IF has_function_privilege('anon','public.get_signing_link_by_token(text)','EXECUTE')
     OR has_function_privilege('authenticated','public.get_signing_link_by_token(text)','EXECUTE')
  THEN RAISE EXCEPTION 'Inherited full-row RPC access remains'; END IF;
END $verify$;
COMMIT;
