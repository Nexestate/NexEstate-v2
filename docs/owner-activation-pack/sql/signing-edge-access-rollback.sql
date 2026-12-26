-- Only for grants created by signing-edge-access-apply.sql. Stop Edge traffic before emergency rollback.
BEGIN;
REVOKE SELECT, UPDATE ON public.signing_links FROM service_role;
DO $verify$
BEGIN
  IF has_any_column_privilege('service_role','public.signing_links','SELECT')
    OR has_any_column_privilege('service_role','public.signing_links','UPDATE') THEN
    RAISE EXCEPTION 'Unexpected remaining privilege. Review grants';
  END IF;
END $verify$;
COMMIT;
