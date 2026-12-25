# בידוד מסמכים — לביצוע רק לאחר אישור

יש לקרוא את [הוראות הבדיקה](STORAGE_DOCUMENT_ISOLATION_HE.md) ולבצע Preflight בנפרד.

```sql
-- HELD. Owner approval required. Target ynpdtbgmbunntckqmcaf only.
-- Existing policies remain in place. Restrictive guards also constrain broad grants.
BEGIN;
DO $guard$
BEGIN
  IF (SELECT count(*) FROM storage.buckets WHERE id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public IS FALSE) <> 3
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass)
  THEN RAISE EXCEPTION 'Three private buckets and storage RLS required'; END IF;
  IF to_regprocedure('public.auth_uid_not_banned()') IS NULL
     OR to_regprocedure('public.is_admin()') IS NULL
     OR to_regprocedure('public.has_property_share(uuid,text)') IS NULL
     OR to_regprocedure('public.owns_property(uuid)') IS NULL
  THEN RAISE EXCEPTION 'Missing authorization helper. Stop for security review'; END IF;
  IF EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND
      (o.name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.+$'
       OR (o.bucket_id = 'tenant-documents' AND NOT EXISTS (
         SELECT 1 FROM public.tenants t WHERE t.id::text = split_part(o.name,'/',2)
         AND coalesce(t.manager_id,t.broker_id)::text = split_part(o.name,'/',1)
         AND o.name ~ '^[^/]+/[^/]+/[^/]+/.+$'))))
  THEN RAISE EXCEPTION 'Unrecognized document paths. Review before applying'; END IF;
END $guard$;
-- The canonical owner folder alone is never proof of tenant access.
CREATE FUNCTION public.nex_document_access(p_bucket text, p_name text, p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $access$
DECLARE
  actor uuid := auth.uid();
  folder text := split_part(p_name,'/',1);
  tenant_key text := split_part(p_name,'/',2);
BEGIN
  IF actor IS NULL OR auth.jwt()->>'is_anonymous' = 'true' OR public.auth_uid_not_banned() IS NOT TRUE
     OR p_name IS NULL OR p_name !~ '^[^/]+/.+$' OR p_name ~ '(^|/)[.]{1,2}(/|$)|//'
  THEN RETURN false; END IF;
  IF p_bucket IN ('documents','agreements-pdf') THEN
    RETURN folder = actor::text OR (NOT p_write AND public.is_admin() IS TRUE);
  END IF;
  IF p_bucket <> 'tenant-documents' OR p_name !~ '^[^/]+/[^/]+/[^/]+/.+$'
     OR tenant_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.tenants t WHERE t.id = tenant_key::uuid
      AND folder = coalesce(t.manager_id,t.broker_id)::text
      AND (t.manager_id = actor OR t.broker_id = actor OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.properties p
          WHERE (p.id = t.property_id OR (t.property_id IS NULL AND EXISTS (
            SELECT 1 FROM public.leases l WHERE l.tenant_id = t.id AND l.property_id = p.id
              AND l.is_active AND l.terminated_date IS NULL
          ))) AND (p.owner_id = actor OR p.broker_id = actor OR public.owns_property(p.id)
            OR public.has_property_share(p.id, CASE WHEN p_write THEN 'edit' ELSE 'view' END))
        ))
  );
END $access$;

REVOKE ALL ON FUNCTION public.nex_document_access(text,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nex_document_access(text,text,boolean) TO authenticated;

CREATE POLICY nex_documents_guard_select ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
USING (CASE WHEN bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') THEN public.nex_document_access(bucket_id, name, false) ELSE true END);

CREATE POLICY nex_documents_allow_select ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated
USING (bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public.nex_document_access(bucket_id, name, false));

CREATE POLICY nex_documents_guard_insert ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (CASE WHEN bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') THEN public.nex_document_access(bucket_id, name, true) ELSE true END);

CREATE POLICY nex_documents_allow_insert ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public.nex_document_access(bucket_id, name, true));

CREATE POLICY nex_documents_guard_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (CASE WHEN bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') THEN public.nex_document_access(bucket_id, name, true) ELSE true END)
WITH CHECK (CASE WHEN bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') THEN public.nex_document_access(bucket_id, name, true) ELSE true END);

CREATE POLICY nex_documents_allow_update ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated
USING (bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public.nex_document_access(bucket_id, name, true))
WITH CHECK (bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public.nex_document_access(bucket_id, name, true));

CREATE POLICY nex_documents_guard_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (CASE WHEN bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') THEN public.nex_document_access(bucket_id, name, true) ELSE true END);

CREATE POLICY nex_documents_allow_delete ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated
USING (bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public.nex_document_access(bucket_id, name, true));

CREATE POLICY nex_documents_guard_anon ON storage.objects AS RESTRICTIVE FOR ALL TO anon
USING (bucket_id NOT IN ('documents', 'agreements-pdf', 'tenant-documents')) WITH CHECK (bucket_id NOT IN ('documents', 'agreements-pdf', 'tenant-documents'));

DO $verify$
BEGIN
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname IN ('nex_documents_guard_select','nex_documents_allow_select','nex_documents_guard_insert','nex_documents_allow_insert','nex_documents_guard_update','nex_documents_allow_update','nex_documents_guard_delete','nex_documents_allow_delete','nex_documents_guard_anon')) <> 9
     OR has_function_privilege('anon','public.nex_document_access(text,text,boolean)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.nex_document_access(text,text,boolean)','EXECUTE')
  THEN RAISE EXCEPTION 'Document policy verification failed'; END IF;
END $verify$;
COMMIT;

-- Read-only checks. All ok values must be true.
SELECT check_name, ok FROM (VALUES
  ('private_buckets', (SELECT count(*) = 3 FROM storage.buckets WHERE id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public IS FALSE)),
  ('rls', (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass)),
  ('policies', (SELECT count(*) = 9 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
    AND (policyname, permissive, cmd, roles::text) IN (
      ('nex_documents_guard_select','RESTRICTIVE','SELECT','{authenticated}'),
      ('nex_documents_allow_select','PERMISSIVE','SELECT','{authenticated}'),
      ('nex_documents_guard_insert','RESTRICTIVE','INSERT','{authenticated}'),
      ('nex_documents_allow_insert','PERMISSIVE','INSERT','{authenticated}'),
      ('nex_documents_guard_update','RESTRICTIVE','UPDATE','{authenticated}'),
      ('nex_documents_allow_update','PERMISSIVE','UPDATE','{authenticated}'),
      ('nex_documents_guard_delete','RESTRICTIVE','DELETE','{authenticated}'),
      ('nex_documents_allow_delete','PERMISSIVE','DELETE','{authenticated}'),
      ('nex_documents_guard_anon','RESTRICTIVE','ALL','{anon}')
    ))),
  ('helper', coalesce(has_function_privilege('authenticated',to_regprocedure('public.nex_document_access(text,text,boolean)'),'EXECUTE')
    AND NOT has_function_privilege('anon',to_regprocedure('public.nex_document_access(text,text,boolean)'),'EXECUTE'), false))
) AS checks(check_name,ok);
SELECT (SELECT count(*) FROM public.leases) AS leases, (SELECT count(*) FROM public.tenants) AS tenants,
       (SELECT count(*) FROM public.property_units) AS units,
       (SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton) AS writes_enabled;
```
