-- Wave B+: agency membership with explicit broker consent and roles.
-- Membership only affects the public office roster and office listing matching
-- (published listings). It never grants access to another broker's CRM,
-- managed properties or finances.

ALTER TABLE agency_public_broker_members
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'agent',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'invited',
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS responded_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agency_members_role_check') THEN
    ALTER TABLE agency_public_broker_members
      ADD CONSTRAINT agency_members_role_check CHECK (role IN ('admin', 'agent'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agency_members_status_check') THEN
    ALTER TABLE agency_public_broker_members
      ADD CONSTRAINT agency_members_status_check CHECK (status IN ('invited', 'active', 'declined', 'left'));
  END IF;
END $$;

-- Existing consented_at values may have been written by the owner under the old
-- FOR ALL policy, so they are not trusted: such rows return to 'invited' and the
-- broker must accept again.
UPDATE agency_public_broker_members
SET consented_at = NULL, display_on_profile = false, responded_at = NULL
WHERE status = 'invited' AND (consented_at IS NOT NULL OR display_on_profile);

CREATE INDEX IF NOT EXISTS idx_agency_members_broker ON agency_public_broker_members (broker_user_id);

CREATE OR REPLACE FUNCTION public.agency_can_manage(p_agency_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM agency_public_profiles ap
    WHERE ap.id = p_agency_profile_id AND ap.owner_user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM agency_public_broker_members m
    WHERE m.agency_profile_id = p_agency_profile_id
      AND m.broker_user_id = auth.uid()
      AND m.status = 'active'
      AND m.role = 'admin'
  );
$$;

-- Owners used to have FOR ALL on member rows, which let them set consented_at
-- for a broker who never agreed. All writes now go through the RPCs below.
DROP POLICY IF EXISTS agency_members_agency_owner_rw ON agency_public_broker_members;
DROP POLICY IF EXISTS agency_members_broker_consent ON agency_public_broker_members;
DROP POLICY IF EXISTS agency_members_select ON agency_public_broker_members;
CREATE POLICY agency_members_select ON agency_public_broker_members
  FOR SELECT TO authenticated
  USING (broker_user_id = (select auth.uid()) OR public.agency_can_manage(agency_profile_id));

CREATE OR REPLACE FUNCTION public.invite_agency_member(
  p_agency_profile_id uuid,
  p_broker_slug text,
  p_role text DEFAULT 'agent'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_broker uuid;
  v_status text;
  v_responded timestamptz;
  v_pending int;
  v_rows int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT public.agency_can_manage(p_agency_profile_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF p_role NOT IN ('admin', 'agent') THEN RAISE EXCEPTION 'invalid_role'; END IF;

  SELECT owner_user_id INTO v_owner FROM agency_public_profiles WHERE id = p_agency_profile_id;
  IF p_role = 'admin' AND v_owner <> v_uid THEN RAISE EXCEPTION 'not_allowed'; END IF;

  SELECT user_id INTO v_broker FROM broker_public_profiles
  WHERE slug = lower(trim(p_broker_slug)) AND is_published = true;
  IF v_broker IS NULL THEN RAISE EXCEPTION 'broker_not_found'; END IF;
  IF v_broker = v_owner THEN RAISE EXCEPTION 'already_member'; END IF;

  SELECT status, responded_at INTO v_status, v_responded FROM agency_public_broker_members
  WHERE agency_profile_id = p_agency_profile_id AND broker_user_id = v_broker;
  IF v_status IN ('active', 'invited') THEN RAISE EXCEPTION 'already_member'; END IF;
  IF v_status = 'declined' AND v_responded > now() - interval '30 days' THEN
    RAISE EXCEPTION 'recently_declined';
  END IF;

  SELECT count(*) INTO v_pending FROM agency_public_broker_members
  WHERE agency_profile_id = p_agency_profile_id AND status = 'invited';
  IF v_pending >= 50 THEN RAISE EXCEPTION 'rate_limited'; END IF;

  INSERT INTO agency_public_broker_members (
    agency_profile_id, broker_user_id, role, status, invited_by,
    display_on_profile, consented_at, responded_at, created_at
  )
  VALUES (p_agency_profile_id, v_broker, p_role, 'invited', v_uid, false, NULL, NULL, now())
  ON CONFLICT (agency_profile_id, broker_user_id) DO UPDATE
  SET role = EXCLUDED.role,
      status = 'invited',
      invited_by = EXCLUDED.invited_by,
      display_on_profile = false,
      consented_at = NULL,
      responded_at = NULL,
      created_at = now()
  WHERE agency_public_broker_members.status IN ('declined', 'left');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN RAISE EXCEPTION 'already_member'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_agency_invite(
  p_agency_profile_id uuid,
  p_accept boolean,
  p_display_on_profile boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  UPDATE agency_public_broker_members
  SET status = CASE WHEN p_accept THEN 'active' ELSE 'declined' END,
      consented_at = CASE WHEN p_accept THEN now() ELSE NULL END,
      display_on_profile = p_accept AND coalesce(p_display_on_profile, false),
      responded_at = now()
  WHERE agency_profile_id = p_agency_profile_id
    AND broker_user_id = auth.uid()
    AND status = 'invited';
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_my_agency_display(p_agency_profile_id uuid, p_display boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  UPDATE agency_public_broker_members
  SET display_on_profile = coalesce(p_display, false)
  WHERE agency_profile_id = p_agency_profile_id
    AND broker_user_id = auth.uid()
    AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'membership_not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_agency(p_agency_profile_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  UPDATE agency_public_broker_members
  SET status = 'left', consented_at = NULL, display_on_profile = false, responded_at = now()
  WHERE agency_profile_id = p_agency_profile_id
    AND broker_user_id = auth.uid()
    AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'membership_not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_agency_member(p_agency_profile_id uuid, p_broker_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_owner boolean;
  v_role text;
  v_status text;
  v_responded timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT public.agency_can_manage(p_agency_profile_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT owner_user_id = auth.uid() INTO v_is_owner FROM agency_public_profiles WHERE id = p_agency_profile_id;
  SELECT role, status, responded_at INTO v_role, v_status, v_responded FROM agency_public_broker_members
  WHERE agency_profile_id = p_agency_profile_id AND broker_user_id = p_broker_user_id;
  IF v_role IS NULL THEN RAISE EXCEPTION 'membership_not_found'; END IF;
  IF v_role = 'admin' AND NOT v_is_owner THEN RAISE EXCEPTION 'not_allowed'; END IF;
  -- Deleting a fresh decline would reset the re-invite cooldown.
  IF v_status = 'declined' AND v_responded > now() - interval '30 days' THEN
    RAISE EXCEPTION 'recently_declined';
  END IF;
  DELETE FROM agency_public_broker_members
  WHERE agency_profile_id = p_agency_profile_id AND broker_user_id = p_broker_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_agency_member_role(
  p_agency_profile_id uuid,
  p_broker_user_id uuid,
  p_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF p_role NOT IN ('admin', 'agent') THEN RAISE EXCEPTION 'invalid_role'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM agency_public_profiles WHERE id = p_agency_profile_id AND owner_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  UPDATE agency_public_broker_members
  SET role = p_role
  WHERE agency_profile_id = p_agency_profile_id
    AND broker_user_id = p_broker_user_id
    AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'membership_not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.my_agency_memberships()
RETURNS TABLE (
  agency_profile_id uuid,
  agency_name text,
  agency_slug text,
  agency_is_published boolean,
  role text,
  status text,
  display_on_profile boolean,
  invited_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT m.agency_profile_id, ap.agency_name, ap.slug, ap.is_published,
         m.role, m.status, m.display_on_profile, m.created_at
  FROM agency_public_broker_members m
  JOIN agency_public_profiles ap ON ap.id = m.agency_profile_id
  WHERE m.broker_user_id = auth.uid()
    AND m.status IN ('invited', 'active')
  ORDER BY m.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.agency_members_for_manager(p_agency_profile_id uuid)
RETURNS TABLE (
  broker_user_id uuid,
  display_name text,
  broker_slug text,
  role text,
  status text,
  display_on_profile boolean,
  invited_at timestamptz,
  responded_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.agency_can_manage(p_agency_profile_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  RETURN QUERY
  SELECT m.broker_user_id,
         coalesce(nullif(trim(bpp.trade_name), ''), nullif(trim(p.full_name), ''), bpp.slug),
         bpp.slug,
         m.role, m.status, m.display_on_profile, m.created_at, m.responded_at
  FROM agency_public_broker_members m
  LEFT JOIN broker_public_profiles bpp ON bpp.user_id = m.broker_user_id
  LEFT JOIN profiles p ON p.id = m.broker_user_id
  WHERE m.agency_profile_id = p_agency_profile_id
  ORDER BY m.status = 'active' DESC, m.created_at DESC;
END;
$$;

-- Office scope for listing matching: owners plus active members of every
-- office the caller owns or belongs to. Used only to filter published listings.
CREATE OR REPLACE FUNCTION public.my_agency_colleague_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH my_agencies AS (
    SELECT id FROM agency_public_profiles WHERE owner_user_id = auth.uid()
    UNION
    SELECT agency_profile_id FROM agency_public_broker_members
    WHERE broker_user_id = auth.uid() AND status = 'active'
  )
  SELECT ap.owner_user_id FROM agency_public_profiles ap JOIN my_agencies a ON a.id = ap.id
  UNION
  SELECT m.broker_user_id FROM agency_public_broker_members m JOIN my_agencies a ON a.id = m.agency_profile_id
  WHERE m.status = 'active';
$$;

CREATE OR REPLACE VIEW public.public_agency_brokers AS
SELECT
  m.agency_profile_id,
  m.broker_user_id,
  m.sort_order,
  bpp.slug AS broker_slug,
  coalesce(nullif(trim(bpp.trade_name), ''), nullif(trim(p.full_name), '')) AS broker_display_name,
  bpp.headline AS broker_headline,
  bpp.avatar_storage_path
FROM agency_public_broker_members m
JOIN agency_public_profiles ap ON ap.id = m.agency_profile_id AND ap.is_published = true
JOIN broker_public_profiles bpp ON bpp.user_id = m.broker_user_id AND bpp.is_published = true
JOIN profiles p ON p.id = m.broker_user_id
WHERE m.display_on_profile = true AND m.consented_at IS NOT NULL AND m.status = 'active';

GRANT SELECT ON public.public_agency_brokers TO anon, authenticated;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'agency_can_manage(uuid)',
    'invite_agency_member(uuid, text, text)',
    'respond_agency_invite(uuid, boolean, boolean)',
    'set_my_agency_display(uuid, boolean)',
    'leave_agency(uuid)',
    'remove_agency_member(uuid, uuid)',
    'set_agency_member_role(uuid, uuid, text)',
    'my_agency_memberships()',
    'agency_members_for_manager(uuid)',
    'my_agency_colleague_ids()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', fn);
  END LOOP;
END $$;
