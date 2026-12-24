-- STAGE 4 ENABLE SERVER GATE — OWNER ONLY, AFTER SEPARATE PERSIST APPROVAL
-- Target: ynpdtbgmbunntckqmcaf
-- Run only after stage4-persist-preflight.sql matches every expected value
-- AND after explicit owner approval to enable business writes.
-- This does not set VITE_ENABLE_AI_LEASE_PERSIST. That remains a separate Vercel step.

BEGIN;

UPDATE public.lease_persist_runtime
SET writes_enabled = true,
    updated_at = now()
WHERE singleton;

COMMIT;

SELECT writes_enabled, updated_at
FROM public.lease_persist_runtime
WHERE singleton;
