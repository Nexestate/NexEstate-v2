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
      'revoke_sessions',
      'bootstrap_owner',
      'transfer_owner'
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

-- Re-assert action_type set for environments that already created the table.
ALTER TABLE public.admin_action_audit
  DROP CONSTRAINT IF EXISTS admin_action_audit_action_type_check;
ALTER TABLE public.admin_action_audit
  ADD CONSTRAINT admin_action_audit_action_type_check CHECK (
    action_type IN (
      'assign_role',
      'ban_user',
      'unban_user',
      'revoke_sessions',
      'bootstrap_owner',
      'transfer_owner'
    )
  );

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

-- Central JWT ban gate for RLS (RESTRICTIVE policies) and SECURITY DEFINER entry points.
-- Does NOT rely on Auth Hook / JWT TTL; evaluates auth.users.banned_until on every request.
CREATE OR REPLACE FUNCTION public.auth_uid_not_banned()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE NOT public.admin_is_user_banned(auth.uid())
  END;
$$;

REVOKE ALL ON FUNCTION public.auth_uid_not_banned() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_uid_not_banned() TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION public.require_active_user()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF public.admin_is_user_banned(v_uid) THEN
    RAISE EXCEPTION 'user_banned' USING ERRCODE = '42501';
  END IF;
  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.require_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.require_active_user() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2b) Owner Principal singleton (UUID only; no email; empty until bootstrap)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_owner_principal (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  bootstrapped_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id),
  note text
);

ALTER TABLE public.platform_owner_principal ENABLE ROW LEVEL SECURITY;

-- No authenticated write path. Reads only via SECURITY DEFINER helpers / admin RPC.
REVOKE ALL ON TABLE public.platform_owner_principal FROM PUBLIC, anon, authenticated;
-- service_role bypasses RLS; keep table locked for Data API roles.
DROP POLICY IF EXISTS platform_owner_principal_no_direct ON public.platform_owner_principal;

CREATE OR REPLACE FUNCTION public.owner_principal_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_id FROM public.platform_owner_principal WHERE id = true LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.owner_principal_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_principal_user_id() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_owner_principal_user(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_owner_principal o
    WHERE o.id = true
      AND o.user_id = p_user_id
  );
$$;

REVOKE ALL ON FUNCTION public.is_owner_principal_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_owner_principal_user(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_owner_principal()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.is_owner_principal_user(auth.uid())
    AND NOT public.admin_is_user_banned(auth.uid());
$$;

REVOKE ALL ON FUNCTION public.is_owner_principal() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_owner_principal() TO authenticated, service_role;

-- One-time bootstrap: service_role / postgres only (auth.uid() IS NULL). No auto-pick.
CREATE OR REPLACE FUNCTION public.admin_bootstrap_owner_principal(
  p_user_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role public.user_role;
  v_action_id text := gen_random_uuid()::text;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'bootstrap_service_role_only' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'missing_target' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(87231406);

  IF EXISTS (SELECT 1 FROM public.platform_owner_principal WHERE id = true) THEN
    RAISE EXCEPTION 'owner_principal_already_set' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_role NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'owner_candidate_not_admin' USING ERRCODE = 'P0001';
  END IF;
  IF public.admin_is_user_banned(p_user_id) THEN
    RAISE EXCEPTION 'owner_candidate_banned' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'auth_user_not_found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.platform_owner_principal (id, user_id, updated_by, note)
  VALUES (true, p_user_id, NULL, nullif(trim(p_reason), ''));

  PERFORM public.admin_log_action(
    v_action_id, NULL, p_user_id, 'bootstrap_owner',
    '{}'::jsonb,
    jsonb_build_object('user_id', p_user_id, 'role', v_role),
    p_reason, 'success'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', p_user_id,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_bootstrap_owner_principal(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_bootstrap_owner_principal(uuid, text) TO service_role;

-- Ops recovery transfer: service_role only. Does not re-open bootstrap.
CREATE OR REPLACE FUNCTION public.admin_transfer_owner_principal(
  p_new_user_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_prev uuid;
  v_role public.user_role;
  v_action_id text := gen_random_uuid()::text;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'bootstrap_service_role_only' USING ERRCODE = '42501';
  END IF;
  IF p_new_user_id IS NULL THEN
    RAISE EXCEPTION 'missing_target' USING ERRCODE = 'P0001';
  END IF;
  IF nullif(trim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(87231406);

  SELECT user_id INTO v_prev FROM public.platform_owner_principal WHERE id = true FOR UPDATE;
  IF v_prev IS NULL THEN
    RAISE EXCEPTION 'owner_principal_required' USING ERRCODE = 'P0001';
  END IF;
  IF p_new_user_id = v_prev THEN
    RETURN jsonb_build_object('ok', true, 'unchanged', true, 'user_id', v_prev);
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = p_new_user_id FOR UPDATE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_role NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'owner_candidate_not_admin' USING ERRCODE = 'P0001';
  END IF;
  IF public.admin_is_user_banned(p_new_user_id) THEN
    RAISE EXCEPTION 'owner_candidate_banned' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.platform_owner_principal
  SET user_id = p_new_user_id,
      updated_at = now(),
      updated_by = NULL,
      note = nullif(trim(p_reason), '')
  WHERE id = true;

  PERFORM public.admin_log_action(
    v_action_id, NULL, p_new_user_id, 'transfer_owner',
    jsonb_build_object('previous_user_id', v_prev),
    jsonb_build_object('user_id', p_new_user_id, 'role', v_role),
    p_reason, 'success'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'previous_user_id', v_prev,
    'user_id', p_new_user_id,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_transfer_owner_principal(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_transfer_owner_principal(uuid, text) TO service_role;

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

-- UUID-based session/refresh revoke (official admin.signOut requires target JWT — unavailable).
-- Deletes auth.sessions + auth.refresh_tokens. Does NOT invalidate already-issued access JWTs;
-- ban gate (RESTRICTIVE RLS + require_active_user) enforces denial until JWT expiry.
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
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'missing_target' USING ERRCODE = 'P0001';
  END IF;

  -- GoTrue: refresh_tokens.user_id is varchar in current schema.
  BEGIN
    DELETE FROM auth.refresh_tokens WHERE user_id = p_user_id::text;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_deleted := v_deleted + coalesce(v_n, 0);
  EXCEPTION
    WHEN undefined_table OR undefined_column THEN
      NULL; -- schema variant; continue to sessions
    WHEN invalid_text_representation THEN
      RAISE;
  END;

  BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_deleted := v_deleted + coalesce(v_n, 0);
  EXCEPTION
    WHEN undefined_table OR undefined_column THEN
      RAISE EXCEPTION 'session_revoke_schema_unsupported' USING ERRCODE = 'P0001';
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
  v_sessions_status text := 'not_needed';
  v_result text := 'success';
  v_partial boolean := false;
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

  -- Owner principal account cannot have role changed via this RPC.
  IF public.is_owner_principal_user(p_target) THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'assign_role',
      jsonb_build_object('previous_role', v_prev),
      jsonb_build_object('requested_role', p_role, 'error', 'owner_principal_protected'),
      p_reason, 'rejected'
    );
    RAISE EXCEPTION 'owner_principal_protected' USING ERRCODE = 'P0001';
  END IF;

  -- Granting/removing admin or superadmin requires Owner Principal (no FE/JWT bypass).
  IF p_role IN ('admin', 'superadmin') OR v_prev IN ('admin', 'superadmin') THEN
    IF public.owner_principal_user_id() IS NULL THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, 'assign_role',
        jsonb_build_object('previous_role', v_prev),
        jsonb_build_object('requested_role', p_role, 'error', 'owner_principal_required'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'owner_principal_required' USING ERRCODE = 'P0001';
    END IF;
    IF NOT public.is_owner_principal() THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, 'assign_role',
        jsonb_build_object('previous_role', v_prev),
        jsonb_build_object('requested_role', p_role, 'error', 'owner_principal_only'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'owner_principal_only' USING ERRCODE = 'P0001';
    END IF;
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
    BEGIN
      v_sessions := public.admin_revoke_user_sessions(p_target);
      v_sessions_status := 'ok';
    EXCEPTION WHEN OTHERS THEN
      v_sessions := 0;
      v_sessions_status := 'failed';
      v_partial := true;
      v_result := 'partial';
    END;
  END IF;

  PERFORM public.admin_log_action(
    v_action_id, v_actor, p_target, 'assign_role',
    jsonb_build_object('previous_role', v_prev),
    jsonb_build_object(
      'new_role', p_role,
      'sessions_revoked', v_sessions,
      'sessions_revoke_status', v_sessions_status,
      'impact', v_impact
    ),
    p_reason, v_result
  );

  RETURN jsonb_build_object(
    'ok', true,
    'partial', v_partial,
    'previous_role', v_prev,
    'new_role', p_role,
    'sessions_revoked', v_sessions,
    'sessions_revoke_status', v_sessions_status,
    'sessions_revoke_failed', (v_sessions_status = 'failed'),
    'impact', v_impact,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_user_role(uuid, public.user_role, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_role(uuid, public.user_role, text, boolean, text) TO authenticated;

-- Remove 2-arg overload to eliminate PostgREST ambiguity (PGRST203).
-- Callers that pass only p_target + p_role still resolve to the 5-arg signature via defaults.
DROP FUNCTION IF EXISTS public.admin_assign_user_role(uuid, public.user_role);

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
  v_sessions_status text := 'not_needed';
  v_action_type text;
  v_result text := 'success';
  v_partial boolean := false;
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

  -- Owner principal cannot be banned/unbanned via normal user-management RPC.
  IF public.is_owner_principal_user(p_target) THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, v_action_type,
      jsonb_build_object('previous_banned_until', v_prev_ban, 'role', v_target_role),
      jsonb_build_object('error', 'owner_principal_protected'),
      p_reason, 'rejected'
    );
    RAISE EXCEPTION 'owner_principal_protected' USING ERRCODE = 'P0001';
  END IF;

  -- Ban/unban of admin or superadmin requires Owner Principal.
  IF v_target_role IN ('admin', 'superadmin') THEN
    IF public.owner_principal_user_id() IS NULL THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, v_action_type,
        jsonb_build_object('previous_banned_until', v_prev_ban, 'role', v_target_role),
        jsonb_build_object('error', 'owner_principal_required'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'owner_principal_required' USING ERRCODE = 'P0001';
    END IF;
    IF NOT public.is_owner_principal() THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, v_action_type,
        jsonb_build_object('previous_banned_until', v_prev_ban, 'role', v_target_role),
        jsonb_build_object('error', 'owner_principal_only'),
        p_reason, 'rejected'
      );
      RAISE EXCEPTION 'owner_principal_only' USING ERRCODE = 'P0001';
    END IF;
  END IF;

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
    BEGIN
      v_sessions := public.admin_revoke_user_sessions(p_target);
      v_sessions_status := 'ok';
    EXCEPTION WHEN OTHERS THEN
      v_sessions := 0;
      v_sessions_status := 'failed';
      v_partial := true;
      v_result := 'partial';
    END;
  END IF;

  PERFORM public.admin_log_action(
    v_action_id, v_actor, p_target, v_action_type,
    jsonb_build_object('previous_banned_until', v_prev_ban, 'role', v_target_role),
    jsonb_build_object(
      'banned_until', p_banned_until,
      'sessions_revoked', v_sessions,
      'sessions_revoke_status', v_sessions_status
    ),
    p_reason, v_result
  );

  -- Ban SOT is written even if session revoke fails; RESTRICTIVE RLS + require_active_user
  -- still deny protected data for residual access JWTs.
  RETURN jsonb_build_object(
    'ok', true,
    'partial', v_partial,
    'action', v_action_type,
    'banned_until', p_banned_until,
    'sessions_revoked', v_sessions,
    'sessions_revoke_status', v_sessions_status,
    'sessions_revoke_failed', (v_sessions_status = 'failed'),
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_ban(uuid, timestamptz, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_user_ban(uuid, timestamptz, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7) Admin user list (profiles + auth enrichment)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_list_managed_users();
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
  email_confirmed_at timestamptz,
  is_owner_principal boolean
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
    u.email_confirmed_at,
    public.is_owner_principal_user(p.id) AS is_owner_principal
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

  -- Owner principal role is immutable via direct UPDATE.
  IF public.is_owner_principal_user(NEW.id) THEN
    NEW.role := OLD.role;
    RETURN NEW;
  END IF;

  -- admin/superadmin transitions require Owner Principal (closes direct UPDATE bypass).
  IF NEW.role IN ('admin', 'superadmin') OR OLD.role IN ('admin', 'superadmin') THEN
    IF NOT public.is_owner_principal() THEN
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

-- ---------------------------------------------------------------------------
-- 9) Admin-callable session revoke (UUID-based; no target JWT required)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_force_revoke_sessions(
  p_target uuid,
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
  v_action_id text := coalesce(nullif(trim(p_action_id), ''), gen_random_uuid()::text);
  v_sessions integer := 0;
  v_sessions_status text := 'ok';
  v_result text := 'success';
  v_partial boolean := false;
  v_target_role public.user_role;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_target IS NULL THEN
    RAISE EXCEPTION 'missing_target' USING ERRCODE = 'P0001';
  END IF;

  IF p_target = v_actor THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'revoke_sessions',
      jsonb_build_object('error', 'self_change_forbidden'),
      '{}'::jsonb, p_reason, 'rejected'
    );
    RAISE EXCEPTION 'self_change_forbidden' USING ERRCODE = 'P0001';
  END IF;

  IF public.is_owner_principal_user(p_target) THEN
    PERFORM public.admin_log_action(
      v_action_id, v_actor, p_target, 'revoke_sessions',
      jsonb_build_object('error', 'owner_principal_protected'),
      '{}'::jsonb, p_reason, 'rejected'
    );
    RAISE EXCEPTION 'owner_principal_protected' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO v_target_role FROM public.profiles WHERE id = p_target;
  IF v_target_role IN ('admin', 'superadmin') THEN
    IF public.owner_principal_user_id() IS NULL THEN
      RAISE EXCEPTION 'owner_principal_required' USING ERRCODE = 'P0001';
    END IF;
    IF NOT public.is_owner_principal() THEN
      PERFORM public.admin_log_action(
        v_action_id, v_actor, p_target, 'revoke_sessions',
        jsonb_build_object('role', v_target_role, 'error', 'owner_principal_only'),
        '{}'::jsonb, p_reason, 'rejected'
      );
      RAISE EXCEPTION 'owner_principal_only' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  BEGIN
    v_sessions := public.admin_revoke_user_sessions(p_target);
  EXCEPTION WHEN OTHERS THEN
    v_sessions := 0;
    v_sessions_status := 'failed';
    v_partial := true;
    v_result := 'partial';
  END;

  PERFORM public.admin_log_action(
    v_action_id, v_actor, p_target, 'revoke_sessions',
    '{}'::jsonb,
    jsonb_build_object(
      'sessions_revoked', v_sessions,
      'sessions_revoke_status', v_sessions_status
    ),
    p_reason, v_result
  );

  IF v_sessions_status = 'failed' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'partial', true,
      'sessions_revoked', v_sessions,
      'sessions_revoke_status', v_sessions_status,
      'sessions_revoke_failed', true,
      'action_id', v_action_id
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'partial', false,
    'sessions_revoked', v_sessions,
    'sessions_revoke_status', v_sessions_status,
    'sessions_revoke_failed', false,
    'action_id', v_action_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_force_revoke_sessions(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_force_revoke_sessions(uuid, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 10) Central ban gate — RESTRICTIVE RLS on all public RLS tables
-- Additive; does not broaden existing permissive policies. TO authenticated only
-- so anon public paths and service_role (RLS bypass) remain intact.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  pol text;
BEGIN
  FOR r IN
    SELECT c.relname AS tbl
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity
  LOOP
    pol := format('ban_gate_authenticated_%s', r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, r.tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.auth_uid_not_banned()) WITH CHECK (public.auth_uid_not_banned())',
      pol, r.tbl
    );
  END LOOP;
END $$;

-- Storage: deny authenticated banned users on object DML/SELECT.
-- Anon/public read policies for published media stay unaffected.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'storage' AND c.relname = 'objects' AND c.relrowsecurity
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS ban_gate_authenticated_storage_objects ON storage.objects';
    EXECUTE $p$
      CREATE POLICY ban_gate_authenticated_storage_objects
      ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
      USING (public.auth_uid_not_banned())
      WITH CHECK (public.auth_uid_not_banned())
    $p$;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 11) Inject require_active_user() into client-callable SECURITY DEFINER plpgsql RPCs
-- Skips RLS helpers, triggers, and intentional public/token entry points.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  fn record;
  def text;
  skip text[] := ARRAY[
    'auth_uid_not_banned',
    'require_active_user',
    'admin_is_user_banned',
    'admin_count_available_admins',
    'admin_log_action',
    'admin_revoke_user_sessions',
    'is_admin',
    'is_owner_principal',
    'is_owner_principal_user',
    'owner_principal_user_id',
    'admin_bootstrap_owner_principal',
    'admin_transfer_owner_principal',
    'is_broker_staff',
    'owns_property',
    'has_property_share',
    'current_user_role',
    'my_agency_colleague_ids',
    'agency_can_manage',
    'marketing_listing_is_published',
    'submit_public_site_inquiry',
    'submit_marketing_listing_lead',
    'submit_broker_profile_lead',
    'submit_agency_profile_lead',
    'get_signing_link_by_token',
    'get_signing_link_public',
    'complete_signing_by_token',
    'get_shared_tenant_card',
    'record_marketing_listing_event',
    'create_public_lead',
    'get_landing_page_by_slug',
    'handle_new_user',
    'claim_pending_invites',
    'profiles_prevent_role_self_escalation'
  ];
BEGIN
  FOR fn IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.prokind = 'f'
      AND p.prorettype <> 'trigger'::regtype
      AND p.proname <> ALL (skip)
      AND NOT (p.proname LIKE 'can\_%' ESCAPE '\')
      AND (
        has_function_privilege('authenticated', p.oid, 'EXECUTE')
        OR has_function_privilege('anon', p.oid, 'EXECUTE')
      )
  LOOP
    def := pg_get_functiondef(fn.oid);
    IF def IS NULL THEN
      CONTINUE;
    END IF;
    IF def !~* 'LANGUAGE plpgsql' THEN
      CONTINUE;
    END IF;
    IF def ~* 'require_active_user\s*\(' THEN
      CONTINUE;
    END IF;
    -- Public/token flows: skip functions that intentionally allow auth.uid() IS NULL.
    IF def ~* 'auth\.uid\(\)\s+IS\s+NULL' AND fn.proname ~* '(public|token|signing|landing|lead|inquiry)' THEN
      CONTINUE;
    END IF;

    -- Inject after the first BEGIN (covers DECLARE ... BEGIN and bare BEGIN bodies).
    def := regexp_replace(
      def,
      '\mBEGIN\M',
      'BEGIN PERFORM public.require_active_user();',
      'i'
    );
    -- Only execute when injection actually changed the body.
    IF def ~* 'PERFORM public\.require_active_user\(\);' THEN
      BEGIN
        EXECUTE def;
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'require_active_user inject skipped for %: %', fn.proname, SQLERRM;
      END;
    END IF;
  END LOOP;
END $$;
