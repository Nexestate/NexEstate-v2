-- Wave D: extended marketing performance metrics, optional period end, agency rollup for managers.

DROP FUNCTION IF EXISTS public.my_marketing_listing_performance(timestamptz);

CREATE OR REPLACE FUNCTION public.my_marketing_listing_performance(
  p_since timestamptz,
  p_until timestamptz DEFAULT now()
)
RETURNS TABLE (
  listing_id uuid,
  title text,
  lifecycle_status text,
  listing_type text,
  views bigint,
  unique_sessions bigint,
  video_starts bigint,
  video_completes bigint,
  contact_clicks bigint,
  shares bigint,
  favorites bigint,
  lead_submits bigint,
  leads bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH mine AS (
    SELECT ml.id, ml.title, ml.lifecycle_status::text AS lifecycle_status, ml.listing_type::text AS listing_type
    FROM marketing_listings ml
    JOIN properties p ON p.id = ml.property_id
    WHERE p.broker_id = auth.uid()
      AND ml.lifecycle_status::text <> 'removed'
  ),
  ev AS (
    SELECT
      e.listing_id,
      count(*) FILTER (WHERE e.event_type = 'listing_view') AS views,
      count(DISTINCT e.session_key) FILTER (WHERE e.event_type = 'listing_view' AND e.session_key IS NOT NULL) AS unique_sessions,
      count(*) FILTER (WHERE e.event_type = 'video_start') AS video_starts,
      count(*) FILTER (WHERE e.event_type = 'video_complete') AS video_completes,
      count(*) FILTER (WHERE e.event_type = 'contact') AS contact_clicks,
      count(*) FILTER (WHERE e.event_type = 'share') AS shares,
      count(*) FILTER (WHERE e.event_type = 'favorite') AS favorites,
      count(*) FILTER (WHERE e.event_type = 'lead_submit') AS lead_submits
    FROM marketing_listing_events e
    WHERE e.listing_id IN (SELECT id FROM mine)
      AND e.created_at >= p_since
      AND e.created_at < p_until
    GROUP BY e.listing_id
  ),
  ld AS (
    SELECT l.marketing_listing_id AS listing_id, count(*) AS leads
    FROM leads l
    WHERE l.marketing_listing_id IN (SELECT id FROM mine)
      AND l.source = 'marketing_listing'
      AND l.created_at >= p_since
      AND l.created_at < p_until
    GROUP BY l.marketing_listing_id
  )
  SELECT
    m.id,
    m.title,
    m.lifecycle_status,
    m.listing_type,
    coalesce(ev.views, 0),
    coalesce(ev.unique_sessions, 0),
    coalesce(ev.video_starts, 0),
    coalesce(ev.video_completes, 0),
    coalesce(ev.contact_clicks, 0),
    coalesce(ev.shares, 0),
    coalesce(ev.favorites, 0),
    coalesce(ev.lead_submits, 0),
    coalesce(ld.leads, 0)
  FROM mine m
  LEFT JOIN ev ON ev.listing_id = m.id
  LEFT JOIN ld ON ld.listing_id = m.id
  ORDER BY m.title;
$$;

REVOKE ALL ON FUNCTION public.my_marketing_listing_performance(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_marketing_listing_performance(timestamptz, timestamptz) TO authenticated;

-- Agency rollup: active members with consent only; managers see broker-level aggregates (no lead PII).
CREATE OR REPLACE FUNCTION public.agency_marketing_performance(
  p_agency_profile_id uuid,
  p_since timestamptz,
  p_until timestamptz DEFAULT now()
)
RETURNS TABLE (
  broker_user_id uuid,
  display_name text,
  views bigint,
  unique_sessions bigint,
  video_starts bigint,
  video_completes bigint,
  contact_clicks bigint,
  leads bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.agency_can_manage(p_agency_profile_id) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  RETURN QUERY
  WITH members AS (
    SELECT ap.owner_user_id AS broker_user_id
    FROM agency_public_profiles ap
    WHERE ap.id = p_agency_profile_id
    UNION
    SELECT m.broker_user_id
    FROM agency_public_broker_members m
    WHERE m.agency_profile_id = p_agency_profile_id
      AND m.status = 'active'
      AND m.display_on_profile = true
  ),
  listings AS (
    SELECT ml.id AS listing_id, p.broker_id
    FROM marketing_listings ml
    JOIN properties p ON p.id = ml.property_id
    WHERE p.broker_id IN (SELECT broker_user_id FROM members)
      AND ml.lifecycle_status::text <> 'removed'
  ),
  ev AS (
    SELECT l.broker_id,
      count(*) FILTER (WHERE e.event_type = 'listing_view') AS views,
      count(DISTINCT e.session_key) FILTER (WHERE e.event_type = 'listing_view' AND e.session_key IS NOT NULL) AS unique_sessions,
      count(*) FILTER (WHERE e.event_type = 'video_start') AS video_starts,
      count(*) FILTER (WHERE e.event_type = 'video_complete') AS video_completes,
      count(*) FILTER (WHERE e.event_type = 'contact') AS contact_clicks
    FROM listings l
    JOIN marketing_listing_events e ON e.listing_id = l.listing_id
    WHERE e.created_at >= p_since AND e.created_at < p_until
    GROUP BY l.broker_id
  ),
  ld AS (
    SELECT p.broker_id, count(*) AS leads
    FROM leads le
    JOIN marketing_listings ml ON ml.id = le.marketing_listing_id
    JOIN properties p ON p.id = ml.property_id
    WHERE p.broker_id IN (SELECT broker_user_id FROM members)
      AND le.source = 'marketing_listing'
      AND le.created_at >= p_since AND le.created_at < p_until
    GROUP BY p.broker_id
  )
  SELECT
    mem.broker_user_id,
    coalesce(nullif(trim(bpp.trade_name), ''), nullif(trim(pr.full_name), ''), bpp.slug, '—'),
    coalesce(ev.views, 0),
    coalesce(ev.unique_sessions, 0),
    coalesce(ev.video_starts, 0),
    coalesce(ev.video_completes, 0),
    coalesce(ev.contact_clicks, 0),
    coalesce(ld.leads, 0)
  FROM members mem
  LEFT JOIN broker_public_profiles bpp ON bpp.user_id = mem.broker_user_id
  LEFT JOIN profiles pr ON pr.id = mem.broker_user_id
  LEFT JOIN ev ON ev.broker_id = mem.broker_user_id
  LEFT JOIN ld ON ld.broker_id = mem.broker_user_id
  ORDER BY coalesce(ev.views, 0) DESC, display_name;
END;
$$;

REVOKE ALL ON FUNCTION public.agency_marketing_performance(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agency_marketing_performance(uuid, timestamptz, timestamptz) TO authenticated;