-- STAGE 3 ROLLBACK — atomic persist RPCs — atomic transaction
-- Does not undo lease/history rows. Run unrecord-stage3-migration.sql if version was recorded.
-- Leaves lease_rental_history in place. Persist gate is dropped with the RPCs.

BEGIN;

DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_lease_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_persist_writes_enabled();
DROP POLICY IF EXISTS lease_persist_runtime_select_authenticated ON public.lease_persist_runtime;
DROP TABLE IF EXISTS public.lease_persist_runtime;

COMMIT;

SELECT (to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NULL) AS apply_rpc_dropped,
       (to_regclass('public.lease_persist_runtime') IS NULL) AS persist_gate_dropped;
