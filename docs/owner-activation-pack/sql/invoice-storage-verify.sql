-- INVOICE STORAGE VERIFY — READ ONLY
-- Stop if any expected value fails. Does not list business documents.

SELECT 'invoice_bucket_exists' AS check_name,
       exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'invoice_bucket_private',
       (SELECT (NOT public)::text FROM storage.buckets WHERE id = 'ai-invoice-imports'),
       'true'
UNION ALL
SELECT 'select_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_select_own')::text,
       'true'
UNION ALL
SELECT 'insert_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_insert_own')::text,
       'true'
UNION ALL
SELECT 'update_policy',
       exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_update_own')::text,
       'true'
UNION ALL
SELECT 'delete_policy_absent',
       (NOT exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_delete_own'))::text,
       'true'
UNION ALL
SELECT 'invoice_objects',
       (SELECT count(*)::text FROM storage.objects WHERE bucket_id = 'ai-invoice-imports'),
       '0'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30';
