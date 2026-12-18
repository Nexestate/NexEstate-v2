-- =============================================================================
-- Finance automation user prefs (JSON toggles only). No money/VAT/history writes.
-- Target: NexEstate ynpdtbgmbunntckqmcaf only.
-- Additive. Rollback after release: disable writes; do not drop rows created by users.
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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_automation_prefs TO authenticated;
