-- Tenant document vault metadata (files in storage bucket tenant-documents)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS document_files jsonb NOT NULL DEFAULT '[]'::jsonb;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tenant-documents',
  'tenant-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.tenant_document_path_tenant_id(p_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF((storage.foldername(p_name))[2], '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.tenant_document_property_ids(p_tenant_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT l.property_id
  FROM public.leases l
  WHERE l.tenant_id = p_tenant_id
    AND l.is_active = true
    AND l.property_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.actor_can_read_tenant_document(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_admin()
    OR (storage.foldername(p_name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = public.tenant_document_path_tenant_id(p_name)
        AND (t.manager_id = auth.uid() OR t.broker_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.tenant_document_property_ids(public.tenant_document_path_tenant_id(p_name)) pid
      WHERE public.has_property_share(pid, 'view')
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.actor_can_write_tenant_document(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_admin()
    OR (storage.foldername(p_name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = public.tenant_document_path_tenant_id(p_name)
        AND (t.manager_id = auth.uid() OR t.broker_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.tenant_document_property_ids(public.tenant_document_path_tenant_id(p_name)) pid
      WHERE public.has_property_share(pid, 'edit')
    )
  );
$$;

DROP POLICY IF EXISTS "tenant_documents_select_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_update_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_select" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_insert" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_update" ON storage.objects;
DROP POLICY IF EXISTS "tenant_documents_delete" ON storage.objects;

CREATE POLICY "tenant_documents_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'tenant-documents'
  AND public.actor_can_read_tenant_document(name)
);

CREATE POLICY "tenant_documents_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'tenant-documents'
  AND public.actor_can_write_tenant_document(name)
);

CREATE POLICY "tenant_documents_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'tenant-documents'
  AND public.actor_can_write_tenant_document(name)
)
WITH CHECK (
  bucket_id = 'tenant-documents'
  AND public.actor_can_write_tenant_document(name)
);

CREATE POLICY "tenant_documents_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'tenant-documents'
  AND public.actor_can_write_tenant_document(name)
);