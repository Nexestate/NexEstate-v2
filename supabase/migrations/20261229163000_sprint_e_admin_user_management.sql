-- Sprint E: secure admin user/role management (local first — do NOT apply to production without owner approval).
-- Extends admin_assign_user_role with last-admin protection, ban-aware is_admin(), append-only audit.
-- Ban uses auth.users.banned_until (no parallel ban system). Session refresh tokens revoked on ban/demote.

-- ---------------------------------------------------------------------------
-- 1) Append-only admin action audit
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_action_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id text NOT NULL,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  previous_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text,
  result text NOT NULL DEFAULT 'success',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_action_audit_action_type_check CHECK (
    action_type IN (
      'assign_role',
      'ban_user',
      'unban_user',
      'revoke_sessions'
    )
  ),
  CONSTRAINT admin_action_audit_result_check CHECK (
    result IN ('success', 'rejected', 'partial', 'error')
  )
);

CREATE INDEX IF NOT EXISTS admin_action_audit_created_idx
  ON public.admin_action_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_action_audit_target_idx
  ON public.admin_action_audit (target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_action_audit_actor_idx
  ON public.admin_action_audit (actor_id, created_at DESC);

ALTER TABLE public.admin_action_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_action_audit_select_admin ON public.admin_action_audit;
CREATE POLICY admin_action_audit_select_admin ON public.admin_action_audit
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- No INSERT/UPDATE/DELETE policies for authenticated — writers are SECURITY DEFINER only.
REVOKE INSERT, UPDATE, DELETE ON public.admin_action_audit FROM anon, authenticated;
GRANT SELECT ON public.admin_action_audit TO authenticated;

-- ---------------------------------------------------------------------------
-- 2) Ban helpers (auth.users is source of truth)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_is_user_banned(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = p_user_id
      AND u.banned_until IS NOT NULL
      AND u.banned_until > now()
  );
$$;

REVOKE ALL ON FUNCTION public.admin_is_user_banned(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_is_user_banned(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_count_available_admins()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT count(*)::integer
  FROM public.profiles p
  WHERE p.role IN ('admin', 'superadmin')
    AND NOT public.admin_is_user_banned(p.id);
$$;

REVOKE ALL ON FUNCTION public.admin_count_available_admins() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_count_available_admins() TO authenticated;

-- Ban-aware admin gate (JWT may still be valid; RLS/RPCs must deny banned admins immediately).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('admin', 'superadmin')
      AND NOT public.admin_is_user_banned(p.id)
  );
$$;

-- ---------------------------------------------------------------------------
-- 3) Audit writer + session revoke
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_log_action(
  p_action_id text,
  p_actor_id uuid,
  p_target_id uuid,
  p_action_type text,
  p_previous jsonb,
  p_new jsonb,
  p_reason text,
  p_result text DEFAULT 'success'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.admin_action_audit (
    action_id, actor_id, target_id, action_type,
    previous_value, new_value, reason, result
  ) VALUES (
    coalesce(nullif(trim(p_action_id), ''), gen_random_uuid()::text),
    p_actor_id,
    p_target_id,
    p_action_type,
    coalesce(p_previous, '{}'::jsonb),
    coalesce(p_new, '{}'::jsonb),
    nullif(trim(p_reason), ''),
    coalesce(nullif(trim(p_result), ''), 'success')
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_log_action(text, uuid, uuid, text, jsonb, jsonb, text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.admin_revoke_user_sessions(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_deleted integer := 0;
  v_n integer;
BEGIN
  -- Best-effort: schema differs slightly across GoTrue versions.
  BEGIN
    -- GoTrue stores refresh_tokens.user_id as varchar, not uuid.
    DELETE FROM auth.refresh_tokens WHERE user_id = p_user_id::text;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_deleted := v_deleted + coalesce(v_n, 0);
  EXCEPTION WHEN undefined_table OR undefined_column OR invalid_text_representation THEN
    NULL;
  END;

  BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_deleted := v_deleted + coalesce(v_n, 0);
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_user_sessions(uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4) Business impact probe (read-only; no ownership transfer)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_role_change_impact(p_target uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_properties integer := 0;
  v_leases integer := 0;
  v_clients integer := 0;
  v_shares integer := 0;
  v_significant boolean := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = p_target;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  BEGIN
    SELECT count(*)::int INTO v_properties
    FROM public.properties
    WHERE created_by = p_target OR owner_id = p_target OR broker_id = p_target;
  EXCEPTION WHEN undefined_column OR undefined_table THEN
    v_properties := 0;
  END;

  BEGIN
    SELECT count(*)::int INTO v_leases
    FROM public.leases
    WHERE manager_id = p_target;
  EXCEPTION WHEN undefined_column OR undefined_table THEN
    v_leases := 0;
  END;

  BEGIN
    SELECT count(*)::int INTO v_clients
    FROM public.clients
    WHERE broker_id = p_target OR created_by = p_target;
  EXCEPTION WHEN undefined_column OR undefined_table THEN
    v_clients := 0;
  END;

  BEGIN
    SELECT count(*)::int INTO v_shares
    FROM public.property_shares
    WHERE shared_with = p_target OR shared_by = p_target;
  EXCEPTION WHEN undefined_column OR undefined_table THEN
    v_shares := 0;
  END;

  v_significant := (v_properties + v_leases + v_clients) > 0
    AND v_role IN ('broker', 'owner', 'manager', 'partner', 'developer', 'admin', 'superadmin');

  RETURN jsonb_build_object(
    'target_id', p_target,
    'current_role', v_role,
    'properties', v_properties,
    'leases', v_leases,
    'clients', v_clients,
    'shares', v_shares,
    'significant', v_significant
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_role_change_impact(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_role_change_impact(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5) Hardened role assignment (server-only; no FE direct role UPDATE)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_assign_user_role(
  p_target uuid,
  p_role public.user_role,
  p_reason text DEFAULT NULL,
  p_acknowledge_impact boolean DEFAULT false,
  p_action_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_actor_role public.user_role;
  v_prev public.user_role;
  v_available integer;
  v_impact jsonb;
  v_action_id text := coalesce(nullif(trim(p_action_id), ''), gen_random_uuid()::text);
  v_sessions integer := 0;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  -- Serialize admin disable / role races across concurrent admins.
  PERFORM pg_advisory_xact_lock(87231405);

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_target = v_actor THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'assign_role',
      jsonb_build_object('error', 'self_change_forbidden'),
      '{}'::jsonb, p_reason, 'rejected'
    );
    RAISE EXCEPTION 'self_change_forbidden' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO v_actor_role FROM public.profiles WHERE id = v_actor;
  SELECT role INTO v_prev FROM public.profiles WHERE id = p_target FOR UPDATE;
  IF v_prev IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF p_role = v_prev THEN
    RETURN jsonb_build_object(
      'ok', true,
      'unchanged', true,
      'previous_role', v_prev,
      'new_role', p_role,
      'action_id', v_action_id
    );
  END IF;

  -- Only superadmin may assign or modify superadmin.
  IF (p_role = 'superadmin' OR v_prev = 'superadmin') AND v_actor_role IS DISTINCT FROM 'superadmin' THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'assign_role',
      jsonb_build_object('previous_role', v_prev),
      jsonb_build_object('requested_role', p_role, 'error', 'superadmin_protected'),
      p_reason, 'rejected'
    );
    RAISE EXCEPTION 'superadmin_protected' USING ERRCODE = 'P0001';
  END IF;

  -- Last available admin protection (banned admins do not count).
  IF v_prev IN ('admin', 'superadmin')
     AND p_role NOT IN ('admin', 'superadmin')
     AND NOT public.admin_is_user_banned(p_target) THEN
    SELECT public.admin_count_available_admins() INTO v_available;
    IF v_available <= 1 THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, 'assign_role',
        jsonb_build_object('previous_role', v_prev, 'available_admins', v_available),
        jsonb_build_object('requested_role', p_role, 'error', 'last_admin_protected'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'last_admin_protected' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_impact := public.admin_role_change_impact(p_target);
  IF coalesce((v_impact->>'significant')::boolean, false)
     AND p_role IN ('buyer', 'receiver')
     AND v_prev NOT IN ('buyer', 'receiver')
     AND NOT coalesce(p_acknowledge_impact, false) THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'assign_role',
      jsonb_build_object('previous_role', v_prev, 'impact', v_impact),
      jsonb_build_object('requested_role', p_role, 'error', 'impact_ack_required'),
      p_reason, 'rejected'
    );
    RAISE EXCEPTION 'impact_ack_required' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.profiles
  SET role = p_role, updated_at = now()
  WHERE id = p_target;

  -- Demotion away from admin: revoke refresh/sessions so old elevated UX cannot linger.
  IF v_prev IN ('admin', 'superadmin') AND p_role NOT IN ('admin', 'superadmin') THEN
    v_sessions := public.admin_revoke_user_sessions(p_target);
  END IF;

  PERFORM public.admin_log_action(
    v_action_id, v_actor, p_target, 'assign_role',
    jsonb_build_object('previous_role', v_prev),
    jsonb_build_object('new_role', p_role, 'sessions_revoked', v_sessions, 'impact', v_impact),
    p_reason, 'success'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'previous_role', v_prev,
    'new_role', p_role,
    'sessions_revoked', v_sessions,
    'impact', v_impact,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_user_role(uuid, public.user_role, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_role(uuid, public.user_role, text, boolean, text) TO authenticated;

-- Backward-compatible 2-arg wrapper used by older callers.
CREATE OR REPLACE FUNCTION public.admin_assign_user_role(p_target uuid, p_role public.user_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.admin_assign_user_role(p_target, p_role, NULL, false, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_user_role(uuid, public.user_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_role(uuid, public.user_role) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6) Ban / unban (auth.users.banned_until) with last-admin + session revoke
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_user_ban(
  p_target uuid,
  p_banned_until timestamptz, -- NULL = unban; far-future / infinity = indefinite
  p_reason text DEFAULT NULL,
  p_action_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_target_role public.user_role;
  v_prev_ban timestamptz;
  v_available integer;
  v_action_id text := coalesce(nullif(trim(p_action_id), ''), gen_random_uuid()::text);
  v_sessions integer := 0;
  v_action_type text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(87231405);

  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_target = v_actor THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'ban_user',
      jsonb_build_object('error', 'self_ban_forbidden'),
      '{}'::jsonb, p_reason, 'rejected'
    );
    RAISE EXCEPTION 'self_ban_forbidden' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO v_target_role FROM public.profiles WHERE id = p_target FOR UPDATE;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT banned_until INTO v_prev_ban FROM auth.users WHERE id = p_target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'auth_user_not_found' USING ERRCODE = 'P0002';
  END IF;

  v_action_type := CASE WHEN p_banned_until IS NULL THEN 'unban_user' ELSE 'ban_user' END;

  -- Banning an available admin requires another available admin.
  IF p_banned_until IS NOT NULL
     AND p_banned_until > now()
     AND v_target_role IN ('admin', 'superadmin')
     AND NOT public.admin_is_user_banned(p_target) THEN
    SELECT public.admin_count_available_admins() INTO v_available;
    IF v_available <= 1 THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, 'ban_user',
        jsonb_build_object('previous_banned_until', v_prev_ban, 'available_admins', v_available),
        jsonb_build_object('requested_banned_until', p_banned_until, 'error', 'last_admin_protected'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'last_admin_protected' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE auth.users
  SET banned_until = p_banned_until
  WHERE id = p_target;

  IF p_banned_until IS NOT NULL AND p_banned_until > now() THEN
    v_sessions := public.admin_revoke_user_sessions(p_target);
  END IF;

  PERFORM public.admin_log_action(
    v_action_id, v_actor, p_target, v_action_type,
    jsonb_build_object('previous_banned_until', v_prev_ban, 'role', v_target_role),
    jsonb_build_object('banned_until', p_banned_until, 'sessions_revoked', v_sessions),
    p_reason, 'success'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'action', v_action_type,
    'banned_until', p_banned_until,
    'sessions_revoked', v_sessions,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_ban(uuid, timestamptz, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_user_ban(uuid, timestamptz, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7) Admin user list (profiles + auth enrichment)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_managed_users()
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  role public.user_role,
  created_at timestamptz,
  updated_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  is_banned boolean,
  email_confirmed_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.email,
    p.role,
    p.created_at,
    p.updated_at,
    u.last_sign_in_at,
    u.banned_until,
    (u.banned_until IS NOT NULL AND u.banned_until > now()) AS is_banned,
    u.email_confirmed_at
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at DESC
  LIMIT 500;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_managed_users() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_managed_users() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_action_audit(p_limit integer DEFAULT 100)
RETURNS SETOF public.admin_action_audit
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT *
  FROM public.admin_action_audit
  ORDER BY created_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 100), 500));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_action_audit(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_action_audit(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8) Harden role trigger — close direct UPDATE bypass of last-admin / self-change
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profiles_prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_actor_is_admin boolean := false;
  v_available integer;
BEGIN
  IF NEW.role IS NOT DISTINCT FROM OLD.role THEN
    RETURN NEW;
  END IF;

  -- Service/postgres maintenance paths (no JWT) keep prior behavior.
  IF v_actor IS NULL THEN
    RETURN NEW;
  END IF;

  v_actor_is_admin := public.is_admin();

  -- Non-admins cannot change any role (including self-escalation).
  IF NOT v_actor_is_admin THEN
    NEW.role := OLD.role;
    RETURN NEW;
  END IF;

  -- Admins cannot change their own role via direct UPDATE (use controlled ops only).
  IF NEW.id = v_actor THEN
    NEW.role := OLD.role;
    RETURN NEW;
  END IF;

  -- Only superadmin may touch superadmin.
  IF (NEW.role = 'superadmin' OR OLD.role = 'superadmin') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = v_actor AND p.role = 'superadmin'
        AND NOT public.admin_is_user_banned(p.id)
    ) THEN
      NEW.role := OLD.role;
      RETURN NEW;
    END IF;
  END IF;

  -- Last available admin cannot be demoted via direct UPDATE.
  IF OLD.role IN ('admin', 'superadmin')
     AND NEW.role NOT IN ('admin', 'superadmin')
     AND NOT public.admin_is_user_banned(OLD.id) THEN
    SELECT public.admin_count_available_admins() INTO v_available;
    IF v_available <= 1 THEN
      NEW.role := OLD.role;
      RETURN NEW;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON TABLE public.admin_action_audit IS
  'Append-only audit of admin user/role/ban actions. No authenticated UPDATE/DELETE.';
COMMENT ON FUNCTION public.admin_assign_user_role(uuid, public.user_role, text, boolean, text) IS
  'Secure role assignment with last-admin, self-change, superadmin, and impact guards.';
COMMENT ON FUNCTION public.admin_set_user_ban(uuid, timestamptz, text, text) IS
  'Ban/unban via auth.users.banned_until; revokes sessions; last-admin safe.';
