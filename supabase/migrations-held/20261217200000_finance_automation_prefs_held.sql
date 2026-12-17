-- =============================================================================
-- HELD — DO NOT APPLY to production (ynpdtbgmbunntckqmcaf) without owner approval.
-- Finance automation user prefs (JSON toggles only). No money/VAT/history writes.
-- Client reads/writes via RLS when table exists; keep in migrations-held until wave sign-off.
-- Move to supabase/migrations/ only after explicit NexEstate owner SQL approval.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.finance_automation_prefs (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.finance_automation_prefs IS
  'Per-user finance automation toggles (lease ending, overdue alerts). JSON only — no ledger mutations.';

ALTER TABLE public.finance_automation_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS finance_automation_prefs_own ON public.finance_automation_prefs;
CREATE POLICY finance_automation_prefs_own ON public.finance_automation_prefs
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));