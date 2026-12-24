-- STAGE 1 UAT CLEANUP VERIFY — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Run after deleting the two UAT objects via Storage UI or Storage API only.
-- Ignore Storage folder markers named .emptyFolderPlaceholder (0-byte UI placeholders).

SELECT count(*) AS remaining_uat_objects
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%'
  AND name NOT LIKE '%/.emptyFolderPlaceholder'
  AND name <> '.emptyFolderPlaceholder';

SELECT count(*) AS empty_folder_placeholders
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND (name LIKE '%/.emptyFolderPlaceholder' OR name = '.emptyFolderPlaceholder');

SELECT count(*) AS ai_lease_imports_excluding_placeholder
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name NOT LIKE '%/.emptyFolderPlaceholder'
  AND name <> '.emptyFolderPlaceholder';

SELECT count(*) AS ai_lease_imports_including_placeholder
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports';

SELECT 'leases' AS check_name, (SELECT count(*)::text FROM public.leases) AS actual, '29' AS expected
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'remaining_uat_objects',
       (SELECT count(*)::text FROM storage.objects
        WHERE bucket_id = 'ai-lease-imports'
          AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%'
          AND name NOT LIKE '%/.emptyFolderPlaceholder'
          AND name <> '.emptyFolderPlaceholder'),
       '0'
UNION ALL
SELECT 'ai_lease_imports_excluding_placeholder',
       (SELECT count(*)::text FROM storage.objects
        WHERE bucket_id = 'ai-lease-imports'
          AND name NOT LIKE '%/.emptyFolderPlaceholder'
          AND name <> '.emptyFolderPlaceholder'),
       '12';
