-- INVOICE STORAGE ROLLBACK
-- Drops invoice policies only. Does not DELETE FROM storage.objects.
-- Blocks bucket removal when invoice objects exist.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'ai-invoice-imports') THEN
    RAISE EXCEPTION 'rollback blocked: ai-invoice-imports contains stored drafts';
  END IF;
END;
$$;

DROP POLICY IF EXISTS ai_invoice_imports_delete_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_update_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_insert_own ON storage.objects;
DROP POLICY IF EXISTS ai_invoice_imports_select_own ON storage.objects;

DELETE FROM storage.buckets
WHERE id = 'ai-invoice-imports'
  AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'ai-invoice-imports');

COMMIT;

SELECT exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports') AS invoice_bucket_exists;
