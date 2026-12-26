-- Owner approval only. After signing-security-apply.sql. Minimal service_role grants for five Edge functions.
-- Covers: signing_links (SELECT,UPDATE); properties (id,title,address); profiles (id,email,full_name,role).
-- No INSERT on signing_links. No anon/authenticated changes. No table-wide grants on properties/profiles.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role' AND rolbypassrls AND NOT rolsuper)
    OR NOT has_schema_privilege('service_role','public','USAGE') THEN
    RAISE EXCEPTION 'Review service_role identity or public schema access';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
    AND policyname='nex_signed_update' AND permissive='RESTRICTIVE') THEN
    RAISE EXCEPTION 'Run signing-security-apply.sql first';
  END IF;
  IF (SELECT count(*) FROM pg_attribute WHERE attrelid='public.signing_links'::regclass AND attacl IS NOT NULL) > 0 THEN
    RAISE EXCEPTION 'Column-level grants on signing_links require manual review';
  END IF;
  IF has_table_privilege('service_role','public.signing_links','INSERT') THEN
    RAISE EXCEPTION 'Unexpected INSERT on signing_links — review before apply';
  END IF;
END $guard$;

-- signing_links: get/complete/generate/send* Edge paths
GRANT SELECT, UPDATE ON TABLE public.signing_links TO service_role;

-- properties: get-signing-link, complete-signing (title, address by id)
GRANT SELECT (id, title, address) ON TABLE public.properties TO service_role;

-- profiles: send-signing-link (role on actor), complete/send-signed-copy (broker email)
GRANT SELECT (id, email, full_name, role) ON TABLE public.profiles TO service_role;

DO $verify$
BEGIN
  IF NOT has_table_privilege('service_role','public.signing_links','SELECT')
    OR NOT has_table_privilege('service_role','public.signing_links','UPDATE') THEN
    RAISE EXCEPTION 'signing_links SELECT or UPDATE missing after grant';
  END IF;
  IF NOT has_column_privilege('service_role','public.properties','id','SELECT')
    OR NOT has_column_privilege('service_role','public.properties','title','SELECT')
    OR NOT has_column_privilege('service_role','public.properties','address','SELECT') THEN
    RAISE EXCEPTION 'properties column SELECT missing after grant';
  END IF;
  IF NOT has_column_privilege('service_role','public.profiles','id','SELECT')
    OR NOT has_column_privilege('service_role','public.profiles','email','SELECT')
    OR NOT has_column_privilege('service_role','public.profiles','full_name','SELECT')
    OR NOT has_column_privilege('service_role','public.profiles','role','SELECT') THEN
    RAISE EXCEPTION 'profiles column SELECT missing after grant';
  END IF;
  IF has_table_privilege('service_role','public.signing_links','INSERT') THEN
    RAISE EXCEPTION 'INSERT on signing_links must remain false for Edge path';
  END IF;
END $verify$;
COMMIT;