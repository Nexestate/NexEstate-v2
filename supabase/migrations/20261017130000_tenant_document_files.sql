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

-- Path v2: {managerId}/{propertyId}/{tenantId}/{requirementId}/file
-- Path v1 (legacy): {managerId}/{tenantId}/... — managers/brokers only; partners require v2.
CREATE OR REPLACE FUNCTION public.tenant_document_path_tenant_id(p_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE((storage.foldername(p_name))[3], '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-'
      THEN NULLIF((storage.foldername(p_name))[3], '')::uuid
    ELSE NULLIF((storage.foldername(p_name))[2], '')::uuid
  END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_document_path_property_id(p_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE((storage.foldername(p_name))[3], '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-'
      THEN NULLIF((storage.foldername(p_name))[2], '')::uuid
    ELSE NULL::uuid
  END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_share_can_access_document(p_name text, p_min_level text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    WHERE public.tenant_document_path_property_id(p_name) IS NOT NULL
      AND public.has_property_share(public.tenant_document_path_property_id(p_name), p_min_level)
      AND EXISTS (
        SELECT 1 FROM public.leases l
        WHERE l.tenant_id = public.tenant_document_path_tenant_id(p_name)
          AND l.property_id = public.tenant_document_path_property_id(p_name)
          AND l.is_active = true
      )
  );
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
    OR public.tenant_share_can_access_document(p_name, 'view')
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
    OR public.tenant_share_can_access_document(p_name, 'edit')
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