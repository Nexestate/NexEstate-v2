-- Rollback 20261205120000_profiles_role_guard.sql (staging only)
-- Restore function bodies from archive captured by profiles_role_guard_capture_before_apply.sql

DROP TRIGGER IF EXISTS profiles_prevent_role_self_escalation ON public.profiles;
DROP FUNCTION IF EXISTS public.profiles_prevent_role_self_escalation();

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id);

-- handle_new_user: replace with archived pg_get_functiondef from pre-apply capture