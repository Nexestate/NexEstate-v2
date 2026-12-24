-- STAGE 4 DISABLE SERVER GATE — OWNER ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Stops further persist/correct/activate writes. Does not undo rows already saved.

BEGIN;

UPDATE public.lease_persist_runtime
SET writes_enabled = false,
    updated_at = now()
WHERE singleton;

COMMIT;

SELECT writes_enabled, updated_at
FROM public.lease_persist_runtime
WHERE singleton;
