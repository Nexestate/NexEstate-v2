-- HELD. Do not apply without owner approval.
-- Private invoice drafts. Owner folder = auth.uid(). No public read.

INSERT INTO storage.buckets (id, name, public)
VALUES ('ai-invoice-imports', 'ai-invoice-imports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS ai_invoice_imports_select_own ON storage.objects;
CREATE POLICY ai_invoice_imports_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_insert_own ON storage.objects;
CREATE POLICY ai_invoice_imports_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_update_own ON storage.objects;
CREATE POLICY ai_invoice_imports_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_delete_own ON storage.objects;
CREATE POLICY ai_invoice_imports_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
