-- Close forged-share and forged-invite escalation.
-- "Sharers can manage shares" (FOR ALL, USING shared_by = auth.uid(), no WITH CHECK) let any signed-in user
-- insert a share of someone else's property to themselves; has_property_share() then granted SELECT/UPDATE on
-- the property and ALL on its units. "Inviters manage pending invites" (FOR ALL, USING invited_by = auth.uid()
-- OR is_broker_staff()) let any user self-invite to any property with intended_role 'owner' and claim it via
-- claim_my_pending_invites() (role upgrade), and let every broker read and edit every invite.
-- Claims matched profiles.email, which users can edit, so an invite addressed to someone else could be claimed;
-- claims now use the confirmed auth.users email and require the inviter to still control the property.
-- Policies, grants and functions change; no rows are read or modified. Admin policies are unchanged.

-- Internal: not executable by API roles; called from SECURITY DEFINER functions only.
CREATE OR REPLACE FUNCTION public.user_can_share_property(p_user_id uuid, p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_user_id IS NOT NULL AND p_property_id IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.id = p_property_id AND (p.broker_id = p_user_id OR p.owner_id = p_user_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.property_shares ps
      WHERE ps.property_id = p_property_id
        AND ps.shared_with = p_user_id
        AND ps.permission_level = 'admin'
        AND (ps.expires_at IS NULL OR ps.expires_at > now())
    )
  );
$$;

REVOKE ALL ON FUNCTION public.user_can_share_property(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_share_property(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.user_can_share_property(auth.uid(), p_property_id);
$$;

REVOKE ALL ON FUNCTION public.can_share_property(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_share_property(uuid) TO authenticated;

-- property_shares
DROP POLICY IF EXISTS "Sharers can manage shares" ON public.property_shares;
DROP POLICY IF EXISTS property_shares_select_owner ON public.property_shares;
DROP POLICY IF EXISTS property_shares_insert ON public.property_shares;
DROP POLICY IF EXISTS property_shares_update ON public.property_shares;
DROP POLICY IF EXISTS property_shares_delete ON public.property_shares;

CREATE POLICY property_shares_select_owner ON public.property_shares
  FOR SELECT TO authenticated
  USING (public.owns_property(property_id));

CREATE POLICY property_shares_insert ON public.property_shares
  FOR INSERT TO authenticated
  WITH CHECK (
    shared_by = auth.uid()
    AND shared_with IS NOT NULL
    AND shared_with <> auth.uid()
    AND public.can_share_property(property_id)
  );

-- Owners manage every share of their property; admin-level recipients only the shares they granted.
CREATE POLICY property_shares_update ON public.property_shares
  FOR UPDATE TO authenticated
  USING (
    shared_with <> auth.uid()
    AND (public.owns_property(property_id) OR (shared_by = auth.uid() AND public.can_share_property(property_id)))
  )
  WITH CHECK (
    shared_with <> auth.uid()
    AND (public.owns_property(property_id) OR (shared_by = auth.uid() AND public.can_share_property(property_id)))
  );

CREATE POLICY property_shares_delete ON public.property_shares
  FOR DELETE TO authenticated
  USING (public.owns_property(property_id) OR shared_by = auth.uid() OR shared_with = auth.uid());

REVOKE ALL ON public.property_shares FROM anon;
REVOKE UPDATE ON public.property_shares FROM authenticated;
GRANT UPDATE (permission_level, expires_at, notes, can_view, can_edit, can_share) ON public.property_shares TO authenticated;

-- pending_invites
DROP POLICY IF EXISTS "Inviters manage pending invites" ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_select ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_insert ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_update ON public.pending_invites;
DROP POLICY IF EXISTS pending_invites_delete ON public.pending_invites;

CREATE POLICY pending_invites_select ON public.pending_invites
  FOR SELECT TO authenticated
  USING (invited_by = auth.uid() OR public.owns_property(property_id));

-- Role-granting invites (intended_role other than buyer) only from broker staff; never to the inviter's own email.
CREATE POLICY pending_invites_insert ON public.pending_invites
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND public.can_share_property(property_id)
    AND lower(email) <> lower(coalesce((SELECT pr.email FROM public.profiles pr WHERE pr.id = auth.uid()), ''))
    AND coalesce(intended_role::text, 'buyer') NOT IN ('admin', 'superadmin')
    AND (coalesce(intended_role::text, 'buyer') = 'buyer' OR public.is_broker_staff())
  );

-- An inviter who lost control of the property may still cancel; any other change needs current control.
CREATE POLICY pending_invites_update ON public.pending_invites
  FOR UPDATE TO authenticated
  USING (invited_by = auth.uid() OR public.owns_property(property_id))
  WITH CHECK (
    (status = 'cancelled' OR public.can_share_property(property_id))
    AND coalesce(intended_role::text, 'buyer') NOT IN ('admin', 'superadmin')
    AND (coalesce(intended_role::text, 'buyer') = 'buyer' OR public.is_broker_staff())
  );

CREATE POLICY pending_invites_delete ON public.pending_invites
  FOR DELETE TO authenticated
  USING (invited_by = auth.uid() OR public.owns_property(property_id));

REVOKE ALL ON public.pending_invites FROM anon;
REVOKE UPDATE ON public.pending_invites FROM authenticated;
GRANT UPDATE (status, permission_level, intended_role, expires_at) ON public.pending_invites TO authenticated;

-- profiles.email mirrors auth.users; only admins (or server-side code without a JWT) may change it.
CREATE OR REPLACE FUNCTION public.profiles_prevent_email_self_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email
     AND auth.uid() IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'superadmin')
     ) THEN
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_prevent_email_self_change ON public.profiles;
CREATE TRIGGER profiles_prevent_email_self_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_prevent_email_self_change();

-- Internal claim for a confirmed email. Existing shares are never changed (DO NOTHING), so an invite cannot
-- rewrite a share granted by someone else. Property invites require the inviter to still control the property;
-- role-only invites require an admin inviter.
CREATE OR REPLACE FUNCTION public.claim_invites_for_user(p_user_id uuid, p_email text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_best_role user_role := 'buyer';
  v_priority int := 0;
  v_invite RECORD;
  v_role_map int;
  v_claimed int := 0;
BEGIN
  IF p_user_id IS NULL OR p_email IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_invite IN
    SELECT * FROM public.pending_invites pi
    WHERE lower(pi.email) = lower(p_email)
      AND COALESCE(pi.status, 'pending') = 'pending'
      AND (pi.expires_at IS NULL OR pi.expires_at > now())
      AND pi.invited_by IS DISTINCT FROM p_user_id
      AND (
        (pi.property_id IS NOT NULL AND public.user_can_share_property(pi.invited_by, pi.property_id))
        OR (
          pi.property_id IS NULL
          AND pi.intended_role IS NOT NULL
          AND pi.intended_role <> 'buyer'
          AND EXISTS (
            SELECT 1 FROM public.profiles p WHERE p.id = pi.invited_by AND p.role IN ('admin', 'superadmin')
          )
        )
      )
  LOOP
    IF v_invite.property_id IS NOT NULL THEN
      INSERT INTO public.property_shares (property_id, shared_with, shared_by, permission_level)
      VALUES (v_invite.property_id, p_user_id, v_invite.invited_by, v_invite.permission_level)
      ON CONFLICT (property_id, shared_with) DO NOTHING;
    END IF;

    UPDATE public.pending_invites
    SET status = 'claimed', accepted_at = now(), claimed_at = now()
    WHERE id = v_invite.id;
    v_claimed := v_claimed + 1;

    v_role_map := CASE v_invite.intended_role::text
      WHEN 'owner' THEN 5 WHEN 'manager' THEN 4 WHEN 'broker' THEN 4
      WHEN 'developer' THEN 3 WHEN 'partner' THEN 2 WHEN 'investor' THEN 1 ELSE 0 END;
    IF v_role_map > v_priority THEN
      v_priority := v_role_map;
      v_best_role := v_invite.intended_role;
    END IF;
  END LOOP;

  IF v_best_role <> 'buyer' THEN
    UPDATE public.profiles SET role = v_best_role WHERE id = p_user_id AND role = 'buyer';
  END IF;

  RETURN v_claimed;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_invites_for_user(uuid, text) FROM PUBLIC, anon, authenticated;

-- Profile insert (signup): claims only if the auth email is already confirmed (e.g. OAuth).
CREATE OR REPLACE FUNCTION public.claim_pending_invites()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_email text;
BEGIN
  SELECT u.email INTO v_email FROM auth.users u
  WHERE u.id = NEW.id AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = lower(NEW.email);
  IF v_email IS NOT NULL THEN
    PERFORM public.claim_invites_for_user(NEW.id, v_email);
  END IF;
  RETURN NEW;
END;
$function$;

-- Auth sets email_confirmed_at in a later UPDATE than the INSERT, so claim when it is set, and keep
-- profiles.email in sync with the confirmed auth email.
CREATE OR REPLACE FUNCTION public.on_auth_user_email_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN
    RETURN NEW;
  END IF;
  UPDATE public.profiles SET email = NEW.email WHERE id = NEW.id AND email IS DISTINCT FROM NEW.email;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    PERFORM public.claim_invites_for_user(NEW.id, NEW.email);
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'on_auth_user_email_confirmed failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.on_auth_user_email_confirmed() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email, email_confirmed_at ON auth.users
  FOR EACH ROW
  WHEN (NEW.email_confirmed_at IS NOT NULL
        AND (OLD.email_confirmed_at IS NULL OR OLD.email IS DISTINCT FROM NEW.email))
  EXECUTE FUNCTION public.on_auth_user_email_confirmed();

-- Login / auth callback.
CREATE OR REPLACE FUNCTION public.claim_my_pending_invites()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_claimed int;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = v_user_id AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'email_not_confirmed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_profile');
  END IF;

  v_claimed := public.claim_invites_for_user(v_user_id, v_email);

  RETURN jsonb_build_object(
    'ok', true,
    'claimed', v_claimed,
    'role', (SELECT role FROM public.profiles WHERE id = v_user_id)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_my_pending_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_my_pending_invites() TO authenticated;

