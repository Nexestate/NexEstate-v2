-- EXPENSES ROLLBACK
-- Blocks DROP when business expense rows exist. Does not delete leases, tenants, vendors, or service requests.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.operating_expenses) THEN
    RAISE EXCEPTION 'rollback blocked: operating_expenses contains business records';
  END IF;
END;
$$;

DROP POLICY IF EXISTS operating_expenses_delete_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_update_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_insert_own ON public.operating_expenses;
DROP POLICY IF EXISTS operating_expenses_select_own ON public.operating_expenses;
DROP TABLE IF EXISTS public.operating_expenses;

COMMIT;

SELECT (to_regclass('public.operating_expenses') IS NULL) AS operating_expenses_dropped;
