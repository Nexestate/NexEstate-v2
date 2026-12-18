-- HELD until a verified production backup and isolated restore succeed.
-- Target: Nexestate/NexEstate-v2 · ynpdtbgmbunntckqmcaf only.
-- Personal UI prefs only. Does not change roles or business data.

CREATE TABLE IF NOT EXISTS public.user_ui_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  nav_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_ui_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_ui_preferences_select_own ON public.user_ui_preferences;
DROP POLICY IF EXISTS user_ui_preferences_upsert_own ON public.user_ui_preferences;
DROP POLICY IF EXISTS user_ui_preferences_update_own ON public.user_ui_preferences;

CREATE POLICY user_ui_preferences_select_own
  ON public.user_ui_preferences
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY user_ui_preferences_upsert_own
  ON public.user_ui_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY user_ui_preferences_update_own
  ON public.user_ui_preferences
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE ON public.user_ui_preferences TO authenticated;
