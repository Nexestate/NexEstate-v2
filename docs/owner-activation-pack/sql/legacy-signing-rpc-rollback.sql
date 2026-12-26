-- Emergency only. Restores the two grants observed in the production preflight.
BEGIN;
DO $guard$
BEGIN
  IF has_function_privilege('anon','public.get_signing_link_by_token(text)','EXECUTE')
     OR has_function_privilege('authenticated','public.get_signing_link_by_token(text)','EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected existing grant'; END IF;
END $guard$;
GRANT EXECUTE ON FUNCTION public.get_signing_link_by_token(text) TO PUBLIC, authenticated;
COMMIT;
