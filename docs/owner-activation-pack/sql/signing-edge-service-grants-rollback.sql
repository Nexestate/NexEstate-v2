-- Emergency only. Revokes ONLY the three grants from signing-edge-service-grants-apply.sql
-- (signing_links table; properties columns id/title/address; profiles columns id/email/full_name/role).
-- Does not REVOKE other service_role privileges. Stop Edge traffic first.
BEGIN;
REVOKE SELECT, UPDATE ON TABLE public.signing_links FROM service_role;
REVOKE SELECT (id, title, address) ON TABLE public.properties FROM service_role;
REVOKE SELECT (id, email, full_name, role) ON TABLE public.profiles FROM service_role;
DO $verify$
BEGIN
  IF has_table_privilege('service_role','public.signing_links','SELECT')
    OR has_table_privilege('service_role','public.signing_links','UPDATE')
    OR has_column_privilege('service_role','public.properties','id','SELECT')
    OR has_column_privilege('service_role','public.profiles','email','SELECT') THEN
    RAISE EXCEPTION 'Unexpected remaining service_role grant — review manually';
  END IF;
END $verify$;
COMMIT;