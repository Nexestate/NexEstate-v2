-- Corrective migration (Option B) — prepared for owner-approved production apply ONLY.
-- Restores invite_agency_member + my_agency_memberships to 20261224100000 behaviour.
-- Drops internal_enqueue_user_notification (no other callers).
-- Does NOT delete rows. Does NOT modify schema_migrations version 20261229100000.
-- Apply only with NEXESTATE_PRODUCTION_SQL_APPROVAL for this file + version 20261229110000.

DROP FUNCTION IF EXISTS public.internal_enqueue_user_notification(uuid, text, text, text, text);

DROP FUNCTION IF EXISTS public.my_agency_memberships();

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

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'invite_agency_member(uuid, text, text)',
    'my_agency_memberships()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', fn);
  END LOOP;
END $$;