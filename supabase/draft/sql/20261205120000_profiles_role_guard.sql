-- PR #7: Prevent self-service role escalation; secure role assignment (staging first; NOT production until approved).

-- 1) Block non-admin users from changing any profile's role (self or other) without admin actor.
CREATE OR REPLACE FUNCTION public.profiles_prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'superadmin')
    ) THEN
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_prevent_role_self_escalation ON public.profiles;
CREATE TRIGGER profiles_prevent_role_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_prevent_role_self_escalation();

-- 2) Signup / OAuth: allowlisted self-service business roles only (never admin/superadmin).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested TEXT := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');
  v_role public.user_role := 'buyer';
BEGIN
  IF v_requested IN (
    'broker', 'developer', 'owner', 'buyer', 'investor', 'manager', 'receiver', 'partner'
  ) THEN
    v_role := v_requested::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''),
      ''
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

-- 3) Role from server-side invites only (property share + admin role-only invites).
CREATE OR REPLACE FUNCTION public.claim_pending_invites()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_best_role user_role := 'buyer';
  v_priority INT := 0;
  v_invite RECORD;
  v_role_map INT;
BEGIN
  FOR v_invite IN
    SELECT * FROM pending_invites pi
    WHERE lower(pi.email) = lower(NEW.email)
      AND pi.status = 'pending'
      AND (pi.expires_at IS NULL OR pi.expires_at > NOW())
      AND (
        pi.property_id IS NOT NULL
        OR (
          pi.property_id IS NULL
          AND pi.intended_role IS NOT NULL
          AND pi.intended_role <> 'buyer'
          AND EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = pi.invited_by
              AND p.role IN ('admin', 'superadmin')
          )
        )
      )
  LOOP
    IF v_invite.property_id IS NOT NULL THEN
      INSERT INTO property_shares (property_id, shared_with, shared_by, permission_level)
      VALUES (v_invite.property_id, NEW.id, v_invite.invited_by, v_invite.permission_level)
      ON CONFLICT (property_id, shared_with) DO NOTHING;
    END IF;

    UPDATE pending_invites
    SET status = 'claimed', accepted_at = NOW(), claimed_at = NOW()
    WHERE id = v_invite.id;

    v_role_map := CASE v_invite.intended_role::text
      WHEN 'owner' THEN 5
      WHEN 'manager' THEN 4
      WHEN 'broker' THEN 4
      WHEN 'developer' THEN 3
      WHEN 'partner' THEN 2
      WHEN 'investor' THEN 1
      ELSE 0
    END;
    IF v_role_map > v_priority THEN
      v_priority := v_role_map;
      v_best_role := v_invite.intended_role;
    END IF;
  END LOOP;

  IF v_best_role <> 'buyer' AND NEW.role = 'buyer' THEN
    UPDATE profiles SET role = v_best_role WHERE id = NEW.id;
    NEW.role := v_best_role;
  END IF;

  RETURN NEW;
END;
$$;

-- 4) Admin may change any profile; self-service cannot change own role (WITH CHECK).
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5) Explicit admin RPC (JWT must be admin; used by admin UI / support).
CREATE OR REPLACE FUNCTION public.admin_assign_user_role(p_target uuid, p_role user_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET role = p_role, updated_at = NOW() WHERE id = p_target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_user_role(uuid, user_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_role(uuid, user_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;