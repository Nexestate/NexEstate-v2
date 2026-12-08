DROP POLICY IF EXISTS "tenant_documents_select_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_delete_own" ON storage.objects;

CREATE POLICY "tenant_documents_select_own"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'tenant-documents'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = ((storage.foldername(name))[2])::uuid
        AND (t.manager_id = auth.uid() OR t.broker_id = auth.uid())
    )
  )
);

CREATE POLICY "tenant_documents_insert_own"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'tenant-documents'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = ((storage.foldername(name))[2])::uuid
        AND (t.manager_id = auth.uid() OR t.broker_id = auth.uid())
    )
  )
);

CREATE POLICY "tenant_documents_delete_own"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'tenant-documents'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = ((storage.foldername(name))[2])::uuid
        AND (t.manager_id = auth.uid() OR t.broker_id = auth.uid())
    )
  )
);