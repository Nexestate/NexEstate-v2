-- Wave A hardening: מגבלות 3×30MB (שרת + Storage), אנליטיקה לפי סוג אירוע, שם מתווך בציבור
-- Target: NexEstate ynpdtbgmbunntckqmcaf — apply via approved pipeline only (not blanket db push)

-- מכסות עתידיות לפי מנוי (ברירת מחדל שמרנית; ללא חיוב אוטומטי)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS marketing_video_max_count integer NOT NULL DEFAULT 3;
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS marketing_video_max_bytes bigint NOT NULL DEFAULT 31457280;

COMMENT ON COLUMN profiles.marketing_video_max_count IS 'מכסת סרטונים למודעה — ניתן להגדיל בחבילות עתיד';
COMMENT ON COLUMN profiles.marketing_video_max_bytes IS 'מקסימום bytes לסרטון בודד — ברירת מחדל 30MB';

UPDATE storage.buckets
SET file_size_limit = 31457280,
    allowed_mime_types = ARRAY['video/mp4', 'video/webm', 'video/quicktime']
WHERE id = 'marketing-listing-videos';

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'marketing-listing-videos',
  'marketing-listing-videos',
  false,
  31457280,
  ARRAY['video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.marketing_listing_video_quota(p_listing_id uuid)
RETURNS TABLE (max_count integer, max_bytes bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    coalesce(p.marketing_video_max_count, 3)::integer,
    coalesce(p.marketing_video_max_bytes, 31457280)::bigint
  FROM marketing_listings ml
  LEFT JOIN profiles p ON p.id = ml.created_by
  WHERE ml.id = p_listing_id;
$$;

CREATE OR REPLACE FUNCTION public.marketing_listing_videos_enforce_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_max_count integer := 3;
  v_max_bytes bigint := 31457280;
  v_current integer;
BEGIN
  SELECT q.max_count, q.max_bytes INTO v_max_count, v_max_bytes
  FROM public.marketing_listing_video_quota(NEW.listing_id) q;

  IF NEW.file_size_bytes IS NOT NULL AND NEW.file_size_bytes > v_max_bytes THEN
    RAISE EXCEPTION 'marketing_video_file_too_large' USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_current
  FROM marketing_listing_videos
  WHERE listing_id = NEW.listing_id
    AND status IN ('uploading', 'ready');

  IF TG_OP = 'INSERT' AND v_current >= v_max_count THEN
    RAISE EXCEPTION 'marketing_video_limit_exceeded' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketing_listing_videos_quota_trg ON marketing_listing_videos;
CREATE TRIGGER marketing_listing_videos_quota_trg
  BEFORE INSERT OR UPDATE OF file_size_bytes ON marketing_listing_videos
  FOR EACH ROW EXECUTE FUNCTION public.marketing_listing_videos_enforce_quota();

-- שם מתווך לפרסום בלבד (ללא חשיפת created_by / קשר)
CREATE OR REPLACE VIEW public.public_marketing_listings AS
SELECT
  ml.id,
  ml.listing_type,
  ml.title,
  ml.description,
  ml.marketing_city AS city,
  ml.marketing_address AS address,
  ml.marketing_area_sqm AS area_sqm,
  ml.marketing_floor AS floor,
  ml.asking_price,
  ml.vat_mode,
  ml.available_from,
  ml.cover_image_path,
  ml.published_at,
  nullif(trim(p.full_name), '') AS broker_display_name
FROM marketing_listings ml
LEFT JOIN profiles p ON p.id = ml.created_by
WHERE ml.lifecycle_status = 'published';

REVOKE ALL ON public.public_marketing_listings FROM anon, authenticated;
GRANT SELECT ON public.public_marketing_listings TO anon, authenticated;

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
  v_hourly integer;
BEGIN
  IF length(v_key) < 8 THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM marketing_listings WHERE id = p_listing_id AND lifecycle_status = 'published'
  ) THEN
    RETURN;
  END IF;

  -- הגנה מפני הצפה (כל הסוגים)
  SELECT count(*) INTO v_hourly
  FROM marketing_listing_events e
  WHERE e.listing_id = p_listing_id
    AND e.session_key = v_key
    AND e.created_at > now() - interval '1 hour';

  IF v_hourly >= 300 THEN
    RETURN;
  END IF;

  -- צפייה ייחודית לדף מודעה בלבד (24 שעות לפי סשן)
  IF p_event_type = 'listing_view' THEN
    IF EXISTS (
      SELECT 1 FROM marketing_listing_events e
      WHERE e.listing_id = p_listing_id
        AND e.event_type = 'listing_view'
        AND e.session_key = v_key
        AND e.created_at > now() - interval '24 hours'
    ) THEN
      RETURN;
    END IF;
  END IF;

  -- מועדפים/שיתוף — דה-דופ קל (5 דקות) למניעת קליקים מרובים
  IF p_event_type IN ('favorite', 'share') THEN
    IF EXISTS (
      SELECT 1 FROM marketing_listing_events e
      WHERE e.listing_id = p_listing_id
        AND e.event_type = p_event_type
        AND e.session_key = v_key
        AND e.created_at > now() - interval '5 minutes'
    ) THEN
      RETURN;
    END IF;
  END IF;

  -- video_start, video_complete, listing_click, contact, whatsapp, lead_submit:
  -- נרשמים ללא דה-דופ 24 שעות (סך צפיות / אינטראקציות אמיתיות)

  INSERT INTO marketing_listing_events (listing_id, event_type, session_key, metadata)
  VALUES (p_listing_id, p_event_type, v_key, coalesce(p_metadata, '{}'));
END;
$$;

REVOKE ALL ON FUNCTION public.record_marketing_listing_event(uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_marketing_listing_event(uuid, text, text, jsonb) TO anon, authenticated;