-- Separate owner approval after signing-security-apply.sql.
-- Preflight: Result 1 from signing-owner-readonly-bundle.sql — treat links_read and links_update independently.
-- Run when links_read=false OR links_update=false (INSERT not required for Edge).
-- STOP without this script if: any column-level grant on signing_links exists; only links_insert_unused is false;
--   links_read=true and links_update=true; or partial/table mix needs manual DBA review.
-- GRANT SELECT,UPDATE is idempotent: fills one missing table privilege without widening beyond those two.
-- No INSERT, DELETE or permissions on other tables.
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
