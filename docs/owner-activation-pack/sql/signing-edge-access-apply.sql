-- Separate owner approval. Only if both links_read and links_update are false and no column grants exist.
-- Never run on a partial grant. No INSERT, DELETE or permissions on other tables.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role' AND rolbypassrls AND NOT rolsuper)
    OR NOT has_schema_privilege('service_role','public','USAGE') THEN
    RAISE EXCEPTION 'Review service_role identity or public schema access';
  END IF;
  IF has_any_column_privilege('service_role','public.signing_links','SELECT')
    OR has_any_column_privilege('service_role','public.signing_links','UPDATE') THEN
    RAISE EXCEPTION 'Existing or partial service_role grants. Review independently';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
    AND policyname='nex_signed_update' AND permissive='RESTRICTIVE') THEN
    RAISE EXCEPTION 'Signing protection must be active first';
  END IF;
END $guard$;
GRANT SELECT, UPDATE ON public.signing_links TO service_role;
DO $verify$
BEGIN
  IF NOT has_table_privilege('service_role','public.signing_links','SELECT')
    OR NOT has_table_privilege('service_role','public.signing_links','UPDATE') THEN
    RAISE EXCEPTION 'Missing signing_links read or update';
  END IF;
END $verify$;
COMMIT;
SELECT has_table_privilege('service_role','public.signing_links','SELECT') AS links_read,
       has_table_privilege('service_role','public.signing_links','UPDATE') AS links_update;
