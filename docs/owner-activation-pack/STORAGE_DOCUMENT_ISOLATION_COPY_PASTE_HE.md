# בידוד מסמכים — רק באישור הבעלים

[תנאי עצירה](STORAGE_DOCUMENT_ISOLATION_HE.md)

```sql
-- HELD. Owner approval required. Target ynpdtbgmbunntckqmcaf only.
-- Existing policies remain in place. Restrictive guards also constrain broad grants.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
  IF (SELECT count(*) FROM storage.buckets WHERE id IN ('documents', 'agreements-pdf', 'tenant-documents') AND public IS FALSE) <> 3
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass)
  THEN RAISE EXCEPTION 'Three private buckets and storage RLS required'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname='ban_gate_authenticated_storage_objects' AND permissive='RESTRICTIVE'
       AND cmd='ALL' AND roles::text='{authenticated}'
       AND qual LIKE '%auth_uid_not_banned()%' AND with_check LIKE '%auth_uid_not_banned()%')
     OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolbypassrls OR rolsuper))
  THEN RAISE EXCEPTION 'Storage RLS or ban gate differs from preflight'; END IF;
  IF (SELECT count(*) FROM pg_proc WHERE oid IN ('public.auth_uid_not_banned()'::regprocedure,
      'public.is_admin()'::regprocedure,'public.owns_property(uuid)'::regprocedure,
      'public.has_property_share(uuid,text)'::regprocedure) AND prosecdef
      AND has_function_privilege('authenticated',oid,'EXECUTE')) <> 4
  THEN RAISE EXCEPTION 'Authorization helpers differ from preflight'; END IF;
  -- No user session. Reject NULL, true and execution failures.
  PERFORM set_config('request.jwt.claims','{}',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  IF auth.uid() IS NOT NULL OR public.is_admin() IS DISTINCT FROM false
     OR public.auth_uid_not_banned() IS DISTINCT FROM false
     OR public.owns_property('00000000-0000-0000-0000-000000000000') IS DISTINCT FROM false
     OR public.has_property_share('00000000-0000-0000-0000-000000000000','view') IS DISTINCT FROM false
  THEN RAISE EXCEPTION 'Authorization helper is not fail-closed with empty claims'; END IF;
  -- Reject the known self-grant path before trusting property shares.
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.property_shares'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='property_shares'
         AND policyname='property_shares_insert' AND with_check LIKE '%can_share_property%'
         AND with_check LIKE '%shared_with%')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='property_shares'
         AND policyname='Sharers can manage shares')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.properties'::regclass
         AND tgname='properties_guard_ownership' AND tgenabled IN ('O','A'))
  THEN RAISE EXCEPTION 'Review property share and ownership guards before enabling tenant access'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.claim_invites_for_user(uuid,text)'::regprocedure
      AND prosrc LIKE '%user_can_share_property%' AND prosrc NOT ILIKE '%UPDATE profiles%'
      AND NOT has_function_privilege('anon',oid,'EXECUTE')
      AND NOT has_function_privilege('authenticated',oid,'EXECUTE'))
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.claim_my_pending_invites()'::regprocedure
      AND prosrc LIKE '%email_confirmed_at%' AND prosrc LIKE '%claim_invites_for_user%')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='pending_invites'
        AND policyname='Inviters manage pending invites')
  THEN RAISE EXCEPTION 'Review invitation and share grants before enabling tenant access'; END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
        AND policyname IN ('documents_insert_authenticated','agreements_pdf_insert_authenticated',
          'tenant_documents_insert_own','tenant_documents_select_own','tenant_documents_delete_own')
        AND permissive='PERMISSIVE' AND roles::text='{authenticated}') <> 5
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tenants'
         AND policyname='Managers can manage tenants' AND qual LIKE '%manager_id%auth.uid()%')
  THEN RAISE EXCEPTION 'Tenant or upload policy differs from production'; END IF;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id IN ('documents','agreements-pdf','tenant-documents'))
  THEN RAISE EXCEPTION 'Document buckets are no longer empty. Review paths and active links first'; END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
       AND policyname IN ('documents_select_authenticated','agreements_pdf_select_authenticated')
       AND cmd='SELECT' AND permissive='PERMISSIVE') <> 2
  THEN RAISE EXCEPTION 'Document policies differ from reported preflight'; END IF;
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
     OR p_write IS NULL OR p_name IS NULL OR p_name !~ '^[^/]+/.+$' OR p_name ~ '(^|/)[.]{1,2}(/|$)|//'
  THEN RETURN false; END IF;
  IF p_bucket IN ('documents','agreements-pdf') THEN
    RETURN folder = actor::text OR (NOT p_write AND public.is_admin() IS TRUE);
  END IF;
  IF p_bucket IS DISTINCT FROM 'tenant-documents' OR p_name !~ '^[^/]+/[^/]+/[^/]+/[^/]+$'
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
              AND l.start_date <= (now() AT TIME ZONE 'Asia/Jerusalem')::date
              AND (l.end_date IS NULL OR l.end_date >= (now() AT TIME ZONE 'Asia/Jerusalem')::date)
              AND NOT EXISTS (SELECT 1 FROM public.leases other
                WHERE other.tenant_id=t.id AND other.is_active AND other.terminated_date IS NULL
                AND other.property_id IS DISTINCT FROM l.property_id)
          ))) AND (p.owner_id = actor OR p.broker_id = actor OR EXISTS (
              SELECT 1 FROM public.property_shares ps WHERE ps.property_id=p.id
                AND ps.shared_with=actor AND (ps.expires_at IS NULL OR ps.expires_at > now())
                AND (ps.permission_level IN ('edit','admin') OR (NOT p_write AND ps.permission_level='view'))
            ))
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
  IF public.nex_document_access('documents','00000000-0000-0000-0000-000000000000/file.pdf',false) IS DISTINCT FROM false
     OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname IN ('nex_documents_guard_select','nex_documents_allow_select','nex_documents_guard_insert','nex_documents_allow_insert','nex_documents_guard_update','nex_documents_allow_update','nex_documents_guard_delete','nex_documents_allow_delete','nex_documents_guard_anon')) <> 9
     OR has_function_privilege('anon','public.nex_document_access(text,text,boolean)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.nex_document_access(text,text,boolean)','EXECUTE')
  THEN RAISE EXCEPTION 'Document policy verification failed'; END IF;
END $verify$;
COMMIT;

-- Read-only checks. All ok values must be true.
SELECT check_name, ok, (SELECT count(*) FROM public.leases) AS leases,
       (SELECT count(*) FROM public.tenants) AS tenants, (SELECT count(*) FROM public.property_units) AS units,
       (SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton) AS writes_enabled
FROM (VALUES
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
  ('ban_gate', EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='ban_gate_authenticated_storage_objects' AND permissive='RESTRICTIVE' AND cmd='ALL')),
  ('restrictive_predicates', (SELECT count(*)=4 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname LIKE 'nex_documents_guard_%' AND roles::text='{authenticated}'
      AND (cmd='INSERT' OR qual LIKE '%nex_document_access%')
      AND (cmd IN ('SELECT','DELETE') OR with_check LIKE '%nex_document_access%'))),
  ('helper', coalesce(has_function_privilege('authenticated',to_regprocedure('public.nex_document_access(text,text,boolean)'),'EXECUTE')
    AND NOT has_function_privilege('anon',to_regprocedure('public.nex_document_access(text,text,boolean)'),'EXECUTE'), false))
) AS checks(check_name,ok);
```
