-- STAGE 1 UAT LIST — READ ONLY
-- Lists private import objects after the owner uploads the synthetic PDF.
-- Does not print file contents. Export to CSV.

SELECT 'storage_objects' AS check_name, (SELECT count(*)::text FROM storage.objects) AS actual
UNION ALL
SELECT 'ai_lease_imports', (SELECT count(*)::text FROM storage.objects WHERE bucket_id = 'ai-lease-imports')
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases)
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants)
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units);

SELECT bucket_id,
       name,
       created_at,
       updated_at,
       metadata->>'size' AS size_bytes,
       metadata->>'mimetype' AS mimetype
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
ORDER BY created_at DESC;

SELECT polname, polcmd,
       pg_get_expr(polqual, polrelid) AS using_expr,
       pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'storage' AND c.relname = 'objects'
  AND polname LIKE 'ai_lease_imports%'
ORDER BY polname;
