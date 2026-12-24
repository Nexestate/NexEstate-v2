-- HELD ROLLBACK for 20261223160000_lease_rental_history_held.sql
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Drops the history table only. Does not delete leases, tenants, units, or documents.
-- Existing history rows are destroyed by this rollback; export them first.

DROP TRIGGER IF EXISTS lease_rental_history_no_truncate ON public.lease_rental_history;
DROP TRIGGER IF EXISTS lease_rental_history_no_update ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
DROP TABLE IF EXISTS public.lease_rental_history;
DROP FUNCTION IF EXISTS public.lease_rental_history_forbid_mutation();
