-- STAGE 1 UAT VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Confirms the synthetic upload objects and that business counts did not change.
-- Does not print file contents.

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'ai_lease_imports', (SELECT count(*)::text FROM storage.objects WHERE bucket_id = 'ai-lease-imports'), '14';

SELECT name,
       metadata->>'size' AS size_bytes,
       metadata->>'mimetype' AS mimetype,
       created_at,
       owner,
       split_part(name, '/', 1) AS folder_user
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name IN (
    '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/original.pdf',
    '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/session.json'
  )
ORDER BY name;
