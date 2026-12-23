-- STAGE 3 ROLLBACK — atomic persist RPCs — atomic transaction
-- Does not undo lease/history rows. Run unrecord-stage3-migration.sql if version was recorded.

BEGIN;

DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);

COMMIT;