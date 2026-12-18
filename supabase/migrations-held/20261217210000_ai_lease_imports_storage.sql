-- Private AI lease import bucket. Target: NexEstate ynpdtbgmbunntckqmcaf only.
-- Owner-only path: {uid}/imports/{queueId}/{file}
-- Rollback after release: disable uploads; do not delete stored contracts.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ai-lease-imports',
  'ai-lease-imports',
  false,
  20971520,
  ARRAY[
    'application/pdf',
    'application/json',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg'
  ]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS ai_lease_imports_select_own ON storage.objects;
DROP POLICY IF EXISTS ai_lease_imports_insert_own ON storage.objects;
DROP POLICY IF EXISTS ai_lease_imports_update_own ON storage.objects;
DROP POLICY IF EXISTS ai_lease_imports_delete_own ON storage.objects;

CREATE POLICY ai_lease_imports_select_own
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'ai-lease-imports'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY ai_lease_imports_insert_own
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ai-lease-imports'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY ai_lease_imports_update_own
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ai-lease-imports'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'ai-lease-imports'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY ai_lease_imports_delete_own
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'ai-lease-imports'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
