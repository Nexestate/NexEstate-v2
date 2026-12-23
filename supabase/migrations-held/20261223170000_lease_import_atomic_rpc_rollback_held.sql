-- HELD ROLLBACK for 20261223170000_lease_import_atomic_rpc_held.sql
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Drops persist RPCs only. Does not delete leases, tenants, units, history, or documents.
-- Turning persist off or dropping these functions does not undo rows already written.
-- Use correct_lease_import_atomic before this rollback if a mistaken persist must be reversed.

DROP FUNCTION IF EXISTS public.activate_due_future_lease_atomic(uuid, boolean);
DROP FUNCTION IF EXISTS public.correct_lease_import_atomic(uuid, text, boolean);
DROP FUNCTION IF EXISTS public.apply_lease_import_atomic(jsonb);
