-- BREAK-GLASS ONLY — removes PR #7 protections and re-opens privilege escalation.
-- Do NOT run as a routine production rollback. Prefer: PITR/snapshot restore, or forward-fix.
-- Requires explicit owner approval + incident ticket.

DROP TRIGGER IF EXISTS profiles_prevent_role_self_escalation ON public.profiles;
DROP FUNCTION IF EXISTS public.profiles_prevent_role_self_escalation();
DROP FUNCTION IF EXISTS public.admin_assign_user_role(uuid, user_role);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE USING (public.is_admin());

-- Restore prior handle_new_user / claim_pending_invites from schema backup — not embedded here.