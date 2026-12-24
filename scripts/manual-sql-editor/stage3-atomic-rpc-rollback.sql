-- STAGE 3 ROLLBACK — atomic persist RPCs — atomic transaction
-- Does not undo lease/history rows. Run unrecord-stage3-migration.sql if version was recorded.
-- Leaves lease_rental_history in place. Persist gate is dropped with the RPCs.
-- Blocks rollback when history already contains business records written by these RPCs.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.lease_rental_history') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.lease_rental_history) THEN
    RAISE EXCEPTION 'rollback blocked: lease_rental_history contains business records';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.activate_due_future_leases_batch(boolean);
DROP FUNCTION IF EXISTS public.cancel_future_lease_atomic(uuid, boolean, text);
DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_restore_lease_from_snapshot(uuid, jsonb);
DROP FUNCTION IF EXISTS public.lease_import_refresh_unit_occupancy(uuid);
DROP FUNCTION IF EXISTS public.lease_import_business_snapshot(uuid, uuid, uuid, uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.lease_import_tenant_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_unit_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_lease_snapshot(uuid);
DROP FUNCTION IF EXISTS public.lease_import_payload_hash(jsonb);
DROP FUNCTION IF EXISTS public.lease_import_lock_unit(uuid);
DROP FUNCTION IF EXISTS public.lease_import_can_manage_property(uuid);
DROP FUNCTION IF EXISTS public.lease_persist_assert_actor();
DROP FUNCTION IF EXISTS public.lease_persist_writes_enabled();
DROP POLICY IF EXISTS lease_persist_runtime_select_authenticated ON public.lease_persist_runtime;
DROP TABLE IF EXISTS public.lease_persist_runtime;

COMMIT;

SELECT (to_regprocedure('public.apply_lease_import_atomic(jsonb)') IS NULL) AS apply_rpc_dropped,
       (to_regclass('public.lease_persist_runtime') IS NULL) AS persist_gate_dropped;
