-- Brings migration history in line with objects that already exist in production
-- (ynpdtbgmbunntckqmcaf) but were created outside migrations. Every statement is
-- idempotent: a no-op in production, and makes Supabase Local match it.

-- property_shares granular permission flags (read by admin shares page)
ALTER TABLE public.property_shares
  ADD COLUMN IF NOT EXISTS can_view boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_edit boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_share boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notes text;

-- tenants.unit_id: backs the property_units -> tenants(*) embed
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS unit_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tenants_unit_id_fkey' AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_unit_id_fkey
      FOREIGN KEY (unit_id) REFERENCES public.property_units(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tenants_unit_id ON public.tenants USING btree (unit_id);

-- Invite claim on login: converts pending_invites for the caller's email into
-- property_shares and upgrades the role by priority owner > manager > partner.
-- Body is identical to the production definition.
CREATE OR REPLACE FUNCTION public.claim_my_pending_invites()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_current_role user_role;
  v_best_role user_role := 'buyer';
  v_priority int := 0;
  v_current_priority int := 0;
  v_invite RECORD;
  v_role_map int;
  v_claimed int := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT email, role INTO v_email, v_current_role FROM profiles WHERE id = v_user_id;
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_profile');
  END IF;

  v_current_priority := CASE v_current_role::text
    WHEN 'owner' THEN 3 WHEN 'manager' THEN 2 WHEN 'partner' THEN 1 ELSE 0 END;

  FOR v_invite IN
    SELECT * FROM pending_invites pi
    WHERE lower(pi.email) = lower(v_email)
      AND pi.property_id IS NOT NULL
      AND COALESCE(pi.status, 'pending') = 'pending'
      AND (pi.expires_at IS NULL OR pi.expires_at > NOW())
  LOOP
    INSERT INTO property_shares (property_id, shared_with, shared_by, permission_level)
    VALUES (v_invite.property_id, v_user_id, v_invite.invited_by, v_invite.permission_level)
    ON CONFLICT (property_id, shared_with) DO UPDATE
      SET permission_level = EXCLUDED.permission_level;

    UPDATE pending_invites
    SET status = 'claimed', accepted_at = NOW(), claimed_at = NOW()
    WHERE id = v_invite.id;

    v_claimed := v_claimed + 1;

    v_role_map := CASE v_invite.intended_role::text
      WHEN 'owner' THEN 3 WHEN 'manager' THEN 2 WHEN 'partner' THEN 1 ELSE 0 END;
    IF v_role_map > v_priority THEN
      v_priority := v_role_map;
      v_best_role := v_invite.intended_role;
    END IF;
  END LOOP;

  IF v_priority > v_current_priority AND v_best_role <> 'buyer' THEN
    UPDATE profiles SET role = v_best_role WHERE id = v_user_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'claimed', v_claimed,
    'role', (SELECT role FROM profiles WHERE id = v_user_id)
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.claim_my_pending_invites() TO authenticated;
