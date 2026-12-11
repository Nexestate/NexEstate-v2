-- Wave D: per-listing marketing performance for the calling broker.
-- Read-only, SECURITY INVOKER (RLS on marketing_listing_events / leads still applies).
-- Scope is the caller's own listings (properties.broker_id = auth.uid()), also for admins,
-- so the page never mixes in other brokers' data.
-- Leads are real CRM rows created by the public listing form (source = 'marketing_listing');
-- a contact click is counted separately and is never a lead.

CREATE OR REPLACE FUNCTION public.my_marketing_listing_performance(p_since timestamptz)
RETURNS TABLE (
  listing_id uuid,
  title text,
  lifecycle_status text,
  listing_type text,
  views bigint,
  video_starts bigint,
  contact_clicks bigint,
  shares bigint,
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
      count(*) FILTER (WHERE e.event_type = 'video_start') AS video_starts,
      count(*) FILTER (WHERE e.event_type = 'contact') AS contact_clicks,
      count(*) FILTER (WHERE e.event_type = 'share') AS shares
    FROM marketing_listing_events e
    WHERE e.listing_id IN (SELECT id FROM mine)
      AND e.created_at >= p_since
    GROUP BY e.listing_id
  ),
  ld AS (
    SELECT l.marketing_listing_id AS listing_id, count(*) AS leads
    FROM leads l
    WHERE l.marketing_listing_id IN (SELECT id FROM mine)
      AND l.source = 'marketing_listing'
      AND l.created_at >= p_since
    GROUP BY l.marketing_listing_id
  )
  SELECT
    m.id,
    m.title,
    m.lifecycle_status,
    m.listing_type,
    coalesce(ev.views, 0),
    coalesce(ev.video_starts, 0),
    coalesce(ev.contact_clicks, 0),
    coalesce(ev.shares, 0),
    coalesce(ld.leads, 0)
  FROM mine m
  LEFT JOIN ev ON ev.listing_id = m.id
  LEFT JOIN ld ON ld.listing_id = m.id
  ORDER BY m.title;
$$;

REVOKE ALL ON FUNCTION public.my_marketing_listing_performance(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_marketing_listing_performance(timestamptz) TO authenticated;
