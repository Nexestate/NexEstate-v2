DROP TRIGGER IF EXISTS profiles_prevent_role_self_escalation ON public.profiles;
DROP FUNCTION IF EXISTS public.profiles_prevent_role_self_escalation();
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
