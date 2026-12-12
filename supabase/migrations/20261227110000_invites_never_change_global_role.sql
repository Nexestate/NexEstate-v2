-- Product decision: a property invitation grants access to that property only. It never changes the
-- recipient's global role (profiles.role), agency membership or property ownership. Global roles are
-- assigned by admins on the users page, behind profiles_prevent_role_self_escalation.
--
-- pending_invites.intended_role is kept for history but is no longer read or writable by clients.
-- Role-only invites (no property) are no longer claimable.

ALTER TABLE public.pending_invites ALTER COLUMN intended_role SET DEFAULT 'buyer';
COMMENT ON COLUMN public.pending_invites.intended_role IS 'Legacy. Never applied to profiles.role.';

REVOKE UPDATE ON public.pending_invites FROM authenticated;
GRANT UPDATE (status, permission_level, expires_at) ON public.pending_invites TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_invites_for_user(p_user_id uuid, p_email text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_invite RECORD;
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
      AND pi.property_id IS NOT NULL
      AND public.user_can_share_property(pi.invited_by, pi.property_id)
  LOOP
    INSERT INTO public.property_shares (property_id, shared_with, shared_by, permission_level)
    VALUES (v_invite.property_id, p_user_id, v_invite.invited_by, v_invite.permission_level)
    ON CONFLICT (property_id, shared_with) DO NOTHING;

    UPDATE public.pending_invites
    SET status = 'claimed', accepted_at = now(), claimed_at = now()
    WHERE id = v_invite.id;
    v_claimed := v_claimed + 1;
  END LOOP;

  RETURN v_claimed;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_invites_for_user(uuid, text) FROM PUBLIC, anon, authenticated;
