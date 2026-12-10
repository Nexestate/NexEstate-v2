-- Phase 10 Wave A: סרטוני מודעות שיווק (bucket נפרד, לא property-images) + אירועי מדידה בסיסיים
-- Target: NexEstate ynpdtbgmbunntckqmcaf — apply via approved migration pipeline only

CREATE TABLE IF NOT EXISTS marketing_listing_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES marketing_listings(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  poster_storage_path text,
  title text,
  description text,
  video_role text NOT NULL DEFAULT 'primary' CHECK (
    video_role IN ('primary', 'vertical', 'horizontal', 'tour')
  ),
  sort_order integer NOT NULL DEFAULT 0,
  file_size_bytes bigint,
  mime_type text,
  duration_seconds numeric,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('uploading', 'ready', 'failed')),
  error_message text,
  reel_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_listing_videos_listing_idx ON marketing_listing_videos(listing_id, sort_order);

ALTER TABLE marketing_listing_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_listing_videos_manager_rw ON marketing_listing_videos;
CREATE POLICY marketing_listing_videos_manager_rw ON marketing_listing_videos
  FOR ALL TO authenticated
  USING (public.can_manage_marketing_listing(listing_id))
  WITH CHECK (public.can_manage_marketing_listing(listing_id));

CREATE OR REPLACE VIEW public.public_marketing_listing_videos AS
SELECT
  v.id,
  v.listing_id,
  v.storage_path,
  v.poster_storage_path,
  v.title,
  v.description,
  v.video_role,
  v.sort_order,
  v.duration_seconds,
  v.reel_primary
FROM marketing_listing_videos v
JOIN marketing_listings ml ON ml.id = v.listing_id
WHERE ml.lifecycle_status = 'published' AND v.status = 'ready';

REVOKE ALL ON public.public_marketing_listing_videos FROM anon, authenticated;
GRANT SELECT ON public.public_marketing_listing_videos TO anon, authenticated;

-- ─── Storage: marketing-listing-videos (פרטי; קריאה ציבורית רק למודעות מפורסמות) ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'marketing-listing-videos',
  'marketing-listing-videos',
  false,
  104857600,
  ARRAY['video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS marketing_listing_videos_public_read ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_videos_manager_insert ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_videos_manager_update ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_videos_manager_delete ON storage.objects;

CREATE POLICY marketing_listing_videos_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'marketing-listing-videos'
    AND (
      public.marketing_listing_is_published(public.marketing_storage_listing_id(name))
      OR public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
    )
  );

CREATE POLICY marketing_listing_videos_manager_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'marketing-listing-videos'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

CREATE POLICY marketing_listing_videos_manager_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'marketing-listing-videos'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

CREATE POLICY marketing_listing_videos_manager_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'marketing-listing-videos'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

CREATE OR REPLACE FUNCTION public.revoke_marketing_listing_videos(p_listing_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  r record;
BEGIN
  IF NOT public.can_manage_marketing_listing(p_listing_id) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  FOR r IN
    SELECT storage_path, poster_storage_path FROM marketing_listing_videos WHERE listing_id = p_listing_id
  LOOP
    IF r.storage_path IS NOT NULL THEN
      DELETE FROM storage.objects WHERE bucket_id = 'marketing-listing-videos' AND name = r.storage_path;
    END IF;
    IF r.poster_storage_path IS NOT NULL THEN
      DELETE FROM storage.objects WHERE bucket_id = 'marketing-listing-videos' AND name = r.poster_storage_path;
    END IF;
  END LOOP;
  DELETE FROM marketing_listing_videos WHERE listing_id = p_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_marketing_listing_videos(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_marketing_listing_videos(uuid) TO authenticated;

-- ─── Analytics (Wave A foundation) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS marketing_listing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES marketing_listings(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN (
      'listing_view',
      'video_start',
      'video_complete',
      'listing_click',
      'favorite',
      'share',
      'contact',
      'whatsapp',
      'lead_submit'
    )
  ),
  session_key text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_listing_events_listing_idx ON marketing_listing_events(listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_listing_events_dedupe_idx
  ON marketing_listing_events(listing_id, event_type, session_key, created_at DESC);

ALTER TABLE marketing_listing_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_listing_events_manager_read ON marketing_listing_events;
CREATE POLICY marketing_listing_events_manager_read ON marketing_listing_events
  FOR SELECT TO authenticated
  USING (public.can_manage_marketing_listing(listing_id));

CREATE OR REPLACE FUNCTION public.record_marketing_listing_event(
  p_listing_id uuid,
  p_event_type text,
  p_session_key text,
  p_metadata jsonb DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key text := left(trim(coalesce(p_session_key, '')), 64);
BEGIN
  IF length(v_key) < 8 THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM marketing_listings WHERE id = p_listing_id AND lifecycle_status = 'published'
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM marketing_listing_events e
    WHERE e.listing_id = p_listing_id
      AND e.event_type = p_event_type
      AND e.session_key = v_key
      AND e.created_at > now() - interval '24 hours'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO marketing_listing_events (listing_id, event_type, session_key, metadata)
  VALUES (p_listing_id, p_event_type, v_key, coalesce(p_metadata, '{}'));
END;
$$;

REVOKE ALL ON FUNCTION public.record_marketing_listing_event(uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_marketing_listing_event(uuid, text, text, jsonb) TO anon, authenticated;