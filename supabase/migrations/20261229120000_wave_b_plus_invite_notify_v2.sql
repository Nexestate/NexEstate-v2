-- Wave B+ forward (local dev / future approved release).
-- Production ledger 20261229100000 used a different body (agency_invite enum bug).
-- See docs/incidents/PRODUCTION_SQL_AS_APPLIED_20261229100000.sql and 20261229110000 rollback in migrations-held/.

CREATE OR REPLACE FUNCTION public.internal_enqueue_user_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO notifications (user_id, type, title, message, severity, link, is_read)
  VALUES (p_user_id, p_type, p_title, p_message, 'info', p_link, false);
END;
$$;

REVOKE ALL ON FUNCTION public.internal_enqueue_user_notification(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;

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
  v_daily int;
  v_rows int;
  v_agency_name text;
  v_inviter_name text;
  v_day_start timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT public.agency_can_manage(p_agency_profile_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF p_role NOT IN ('admin', 'agent') THEN RAISE EXCEPTION 'invalid_role'; END IF;

  SELECT owner_user_id, agency_name INTO v_owner, v_agency_name
  FROM agency_public_profiles WHERE id = p_agency_profile_id;
  IF p_role = 'admin' AND v_owner <> v_uid THEN RAISE EXCEPTION 'not_allowed'; END IF;

  v_day_start := date_trunc('day', timezone('Asia/Jerusalem', now())) AT TIME ZONE 'Asia/Jerusalem';
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text), hashtext(v_day_start::text));
  SELECT count(*) INTO v_daily FROM agency_public_broker_members
  WHERE invited_by = v_uid AND created_at >= v_day_start;
  IF v_daily >= 25 THEN RAISE EXCEPTION 'daily_invite_limit'; END IF;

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

  SELECT coalesce(nullif(trim(p.full_name), ''), nullif(trim(bpp.trade_name), ''), bpp.slug, left(p.email, 40))
  INTO v_inviter_name
  FROM profiles p
  LEFT JOIN broker_public_profiles bpp ON bpp.user_id = p.id
  WHERE p.id = v_uid;

  PERFORM public.internal_enqueue_user_notification(
    v_broker,
    'info',
    'הזמנה להצטרף למשרד',
    format(
      'הוזמנת על ידי %s להצטרף למשרד «%s». לאשר או לדחות בהגדרות ‹ פרופיל שיווקי.',
      coalesce(v_inviter_name, 'מנהל/ת המשרד'),
      coalesce(v_agency_name, 'משרד')
    ),
    '/broker/settings'
  );
END;
$$;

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
  invited_at timestamptz,
  invited_by_name text,
  invited_by_slug text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT m.agency_profile_id,
         ap.agency_name,
         ap.slug,
         ap.is_published,
         m.role,
         m.status,
         m.display_on_profile,
         m.created_at,
         coalesce(nullif(trim(ibp.full_name), ''), nullif(trim(ibpp.trade_name), ''), ibpp.slug),
         ibpp.slug
  FROM agency_public_broker_members m
  JOIN agency_public_profiles ap ON ap.id = m.agency_profile_id
  LEFT JOIN profiles ibp ON ibp.id = m.invited_by
  LEFT JOIN broker_public_profiles ibpp ON ibpp.user_id = m.invited_by
  WHERE m.broker_user_id = auth.uid()
    AND m.status IN ('invited', 'active')
  ORDER BY m.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.my_agency_memberships() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_agency_memberships() TO authenticated;