-- HELD until a verified production backup and isolated restore succeed.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Additive import-job tracking. Does not change the 29 existing leases.

CREATE TABLE IF NOT EXISTS public.ai_lease_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'uploaded',
  source_filename text,
  storage_path text,
  extraction jsonb NOT NULL DEFAULT '{}'::jsonb,
  match jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_lease_import_jobs_status_chk CHECK (
    status IN ('uploaded', 'extracted', 'reviewed', 'applied', 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS ai_lease_import_jobs_user_updated_idx
  ON public.ai_lease_import_jobs (user_id, updated_at DESC);

ALTER TABLE public.ai_lease_import_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_lease_import_jobs_select_own ON public.ai_lease_import_jobs;
DROP POLICY IF EXISTS ai_lease_import_jobs_insert_own ON public.ai_lease_import_jobs;
DROP POLICY IF EXISTS ai_lease_import_jobs_update_own ON public.ai_lease_import_jobs;

CREATE POLICY ai_lease_import_jobs_select_own
  ON public.ai_lease_import_jobs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY ai_lease_import_jobs_insert_own
  ON public.ai_lease_import_jobs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY ai_lease_import_jobs_update_own
  ON public.ai_lease_import_jobs
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE ON public.ai_lease_import_jobs TO authenticated;
