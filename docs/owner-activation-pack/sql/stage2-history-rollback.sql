-- STAGE 2 ROLLBACK — lease_rental_history — atomic transaction
-- Export history rows first if any exist. Run unrecord-stage2-migration.sql if version was recorded.

BEGIN;

DROP TRIGGER IF EXISTS lease_rental_history_no_truncate ON public.lease_rental_history;
DROP TRIGGER IF EXISTS lease_rental_history_no_update ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_insert_own ON public.lease_rental_history;
DROP POLICY IF EXISTS lease_rental_history_select_own ON public.lease_rental_history;
DROP TABLE IF EXISTS public.lease_rental_history;
DROP FUNCTION IF EXISTS public.lease_rental_history_forbid_mutation();

COMMIT;

SELECT (to_regclass('public.lease_rental_history') IS NULL) AS history_table_dropped;
