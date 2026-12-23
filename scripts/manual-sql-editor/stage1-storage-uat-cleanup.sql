-- STAGE 1 UAT CLEANUP — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Deletes ONLY the two synthetic UAT objects from 23.12.2026.
-- Do not run until refresh-from-server UAT is done.
-- Prefer Storage UI deletion of these exact paths.
-- This SQL removes the catalog rows for those two names only.

BEGIN;

DELETE FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name IN (
    '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/original.pdf',
    '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/session.json'
  );

COMMIT;

SELECT count(*) AS remaining_uat_objects
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports'
  AND name LIKE '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/%';

SELECT count(*) AS ai_lease_imports_after_cleanup
FROM storage.objects
WHERE bucket_id = 'ai-lease-imports';
