-- Separate incident approval only. Re-exposes previous broad access. No object changes.
BEGIN;
DROP POLICY nex_documents_guard_select ON storage.objects;
DROP POLICY nex_documents_allow_select ON storage.objects;
DROP POLICY nex_documents_guard_insert ON storage.objects;
DROP POLICY nex_documents_allow_insert ON storage.objects;
DROP POLICY nex_documents_guard_update ON storage.objects;
DROP POLICY nex_documents_allow_update ON storage.objects;
DROP POLICY nex_documents_guard_delete ON storage.objects;
DROP POLICY nex_documents_allow_delete ON storage.objects;
DROP POLICY nex_documents_guard_anon ON storage.objects;
DROP FUNCTION public.nex_document_access(text,text,boolean);
COMMIT;
