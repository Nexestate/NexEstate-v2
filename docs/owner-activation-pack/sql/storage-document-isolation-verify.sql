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
