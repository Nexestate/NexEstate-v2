-- Wave B completion + מכסת וידאו ברמת חשבון + CRM לידים מפרופיל
-- Target: ynpdtbgmbunntckqmcaf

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
  nullif(trim(p.full_name), '') AS broker_display_name,
  ml.created_by AS broker_user_id
FROM marketing_listings ml
LEFT JOIN profiles p ON p.id = ml.created_by
WHERE ml.lifecycle_status = 'published';

REVOKE ALL ON public.public_marketing_listings FROM anon, authenticated;
GRANT SELECT ON public.public_marketing_listings TO anon, authenticated;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS marketing_video_account_max_bytes bigint NOT NULL DEFAULT 157286400;

COMMENT ON COLUMN profiles.marketing_video_account_max_bytes IS 'מכסת אחסון סרטוני שיווק כוללת לחשבון (ברירת מחדל ~150MB)';

ALTER TABLE broker_public_profiles
  ADD COLUMN IF NOT EXISTS trade_name text,
  ADD COLUMN IF NOT EXISTS license_number_public text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS cover_storage_path text;

ALTER TABLE agency_public_profiles
  ADD COLUMN IF NOT EXISTS cover_storage_path text,
  ADD COLUMN IF NOT EXISTS website_url text;

CREATE TABLE IF NOT EXISTS agency_public_broker_members (
  agency_profile_id uuid NOT NULL REFERENCES agency_public_profiles(id) ON DELETE CASCADE,
  broker_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  display_on_profile boolean NOT NULL DEFAULT false,
  consented_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agency_profile_id, broker_user_id)
);

ALTER TABLE agency_public_broker_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agency_members_agency_owner_rw ON agency_public_broker_members;
CREATE POLICY agency_members_agency_owner_rw ON agency_public_broker_members
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM agency_public_profiles ap
      WHERE ap.id = agency_public_broker_members.agency_profile_id AND ap.owner_user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM agency_public_profiles ap
      WHERE ap.id = agency_public_broker_members.agency_profile_id AND ap.owner_user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS agency_members_broker_consent ON agency_public_broker_members;
CREATE POLICY agency_members_broker_consent ON agency_public_broker_members
  FOR UPDATE TO authenticated
  USING (broker_user_id = (select auth.uid()))
  WITH CHECK (broker_user_id = (select auth.uid()));

CREATE TABLE IF NOT EXISTS public_profile_reserved_slugs (
  slug text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'reserved'
);

INSERT INTO public_profile_reserved_slugs (slug, reason) VALUES
  ('admin', 'system'),
  ('api', 'system'),
  ('agent', 'route'),
  ('agency', 'route'),
  ('broker', 'route'),
  ('market', 'route'),
  ('reels', 'route'),
  ('login', 'auth'),
  ('register', 'auth'),
  ('settings', 'app'),
  ('dashboard', 'app')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.public_profile_slug_is_available(p_slug text, p_exclude_user_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    length(trim(p_slug)) >= 3
    AND NOT EXISTS (SELECT 1 FROM public_profile_reserved_slugs r WHERE r.slug = trim(p_slug))
    AND NOT EXISTS (
      SELECT 1 FROM broker_public_profiles b
      WHERE b.slug = trim(p_slug) AND (p_exclude_user_id IS NULL OR b.user_id <> p_exclude_user_id)
    )
    AND NOT EXISTS (SELECT 1 FROM agency_public_profiles a WHERE a.slug = trim(p_slug));
$$;

CREATE OR REPLACE FUNCTION public.marketing_account_video_bytes_used(p_user_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(sum(v.file_size_bytes), 0)::bigint
  FROM marketing_listing_videos v
  JOIN marketing_listings ml ON ml.id = v.listing_id
  WHERE ml.created_by = p_user_id AND v.status IN ('uploading', 'ready');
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
  v_account_max bigint := 157286400;
  v_current integer;
  v_account_used bigint;
  v_owner uuid;
BEGIN
  SELECT ml.created_by INTO v_owner FROM marketing_listings ml WHERE ml.id = NEW.listing_id;

  SELECT q.max_count, q.max_bytes INTO v_max_count, v_max_bytes
  FROM public.marketing_listing_video_quota(NEW.listing_id) q;

  IF v_owner IS NOT NULL THEN
    SELECT coalesce(p.marketing_video_account_max_bytes, 157286400) INTO v_account_max
    FROM profiles p WHERE p.id = v_owner;
    v_account_used := public.marketing_account_video_bytes_used(v_owner);
    IF TG_OP = 'INSERT' AND NEW.file_size_bytes IS NOT NULL
      AND v_account_used + NEW.file_size_bytes > v_account_max THEN
      RAISE EXCEPTION 'marketing_video_account_quota_exceeded' USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.file_size_bytes IS NOT NULL AND NEW.file_size_bytes IS DISTINCT FROM OLD.file_size_bytes THEN
      v_account_used := v_account_used - coalesce(OLD.file_size_bytes, 0) + NEW.file_size_bytes;
      IF v_account_used > v_account_max THEN
        RAISE EXCEPTION 'marketing_video_account_quota_exceeded' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF NEW.file_size_bytes IS NOT NULL AND NEW.file_size_bytes > v_max_bytes THEN
    RAISE EXCEPTION 'marketing_video_file_too_large' USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_current
  FROM marketing_listing_videos
  WHERE listing_id = NEW.listing_id AND status IN ('uploading', 'ready');

  IF TG_OP = 'INSERT' AND v_current >= v_max_count THEN
    RAISE EXCEPTION 'marketing_video_limit_exceeded' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Storage: תמונות פרופיל ציבורי (פרטי; קריאה רק לפרופילים מפורסמים)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'broker-public-media',
  'broker-public-media',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.broker_public_media_user_id(p_path text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(split_part(p_path, '/', 1), '')::uuid;
$$;

DROP POLICY IF EXISTS broker_public_media_owner_rw ON storage.objects;
DROP POLICY IF EXISTS broker_public_media_public_read ON storage.objects;

CREATE POLICY broker_public_media_owner_rw ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND public.broker_public_media_user_id(name) = (select auth.uid())
  )
  WITH CHECK (
    bucket_id = 'broker-public-media'
    AND public.broker_public_media_user_id(name) = (select auth.uid())
  );

CREATE POLICY broker_public_media_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'broker-public-media'
    AND (
      EXISTS (
        SELECT 1 FROM broker_public_profiles bpp
        WHERE bpp.user_id = public.broker_public_media_user_id(name) AND bpp.is_published = true
      )
      OR EXISTS (
        SELECT 1 FROM agency_public_profiles ap
        WHERE ap.owner_user_id = public.broker_public_media_user_id(name) AND ap.is_published = true
      )
    )
  );

DROP VIEW IF EXISTS public.public_agency_brokers;
DROP VIEW IF EXISTS public.public_broker_profiles;

CREATE VIEW public.public_broker_profiles AS
SELECT
  bpp.id,
  bpp.user_id AS broker_user_id,
  bpp.slug,
  coalesce(nullif(trim(bpp.trade_name), ''), nullif(trim(p.full_name), '')) AS display_name,
  bpp.trade_name,
  bpp.headline,
  bpp.bio,
  bpp.specialties,
  bpp.service_areas,
  bpp.phone_public,
  bpp.email_public,
  bpp.whatsapp_e164,
  bpp.website_url,
  bpp.license_number_public,
  bpp.avatar_storage_path,
  bpp.logo_storage_path,
  bpp.cover_storage_path,
  bpp.show_active_listings,
  bpp.show_property_videos,
  bpp.published_at,
  bpp.seo_title,
  bpp.seo_description
FROM broker_public_profiles bpp
JOIN profiles p ON p.id = bpp.user_id
WHERE bpp.is_published = true;

REVOKE ALL ON public.public_broker_profiles FROM anon, authenticated;
GRANT SELECT ON public.public_broker_profiles TO anon, authenticated;

DROP VIEW IF EXISTS public.public_agency_profiles;

CREATE VIEW public.public_agency_profiles AS
SELECT
  ap.id,
  ap.owner_user_id,
  ap.slug,
  ap.agency_name,
  ap.headline,
  ap.bio,
  ap.specialties,
  ap.service_areas,
  ap.phone_public,
  ap.email_public,
  ap.whatsapp_e164,
  ap.website_url,
  ap.logo_storage_path,
  ap.cover_storage_path,
  ap.published_at,
  ap.seo_title,
  ap.seo_description
FROM agency_public_profiles ap
WHERE ap.is_published = true;

REVOKE ALL ON public.public_agency_profiles FROM anon, authenticated;
GRANT SELECT ON public.public_agency_profiles TO anon, authenticated;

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
WHERE m.display_on_profile = true AND m.consented_at IS NOT NULL;

GRANT SELECT ON public.public_agency_brokers TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_broker_profile_lead(
  p_broker_user_id uuid,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text,
  p_message text,
  p_source_slug text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_lead_id uuid;
  v_name text := left(trim(coalesce(p_contact_name, '')), 120);
  v_phone text := regexp_replace(coalesce(p_contact_phone, ''), '\D', '', 'g');
  v_recent int;
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'invalid_name' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM broker_public_profiles WHERE user_id = p_broker_user_id AND is_published = true
  ) THEN
    RAISE EXCEPTION 'broker_not_public' USING ERRCODE = 'check_violation';
  END IF;

  IF length(v_phone) >= 9 THEN
    SELECT id INTO v_lead_id FROM leads
    WHERE broker_id = p_broker_user_id
      AND source = 'broker_profile'
      AND regexp_replace(phone, '\D', '', 'g') = v_phone
      AND created_at > now() - interval '24 hours'
    ORDER BY created_at DESC LIMIT 1;
    IF v_lead_id IS NOT NULL THEN
      RETURN v_lead_id;
    END IF;
  END IF;

  SELECT count(*) INTO v_recent FROM leads
  WHERE broker_id = p_broker_user_id AND source = 'broker_profile' AND created_at > now() - interval '10 minutes';
  IF v_recent >= 15 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO broker_profile_leads (
    broker_user_id, contact_name, contact_phone, contact_email, message, source_slug, metadata
  )
  VALUES (
    p_broker_user_id,
    v_name,
    nullif(left(trim(coalesce(p_contact_phone, '')), 32), ''),
    nullif(left(trim(coalesce(p_contact_email, '')), 254), ''),
    nullif(left(trim(coalesce(p_message, '')), 2000), ''),
    nullif(left(trim(coalesce(p_source_slug, '')), 64), ''),
    coalesce(p_metadata, '{}')
  )
  RETURNING id INTO v_id;

  INSERT INTO leads (broker_id, full_name, phone, email, status, source, notes)
  VALUES (
    p_broker_user_id,
    v_name,
    nullif(v_phone, ''),
    nullif(left(trim(coalesce(p_contact_email, '')), 254), ''),
    'new',
    'broker_profile',
    coalesce(nullif(left(trim(coalesce(p_message, '')), 2000), ''), 'פנייה מפרופיל מתווך ציבורי')
  )
  RETURNING id INTO v_lead_id;

  RETURN v_lead_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_agency_profile_lead(
  p_agency_profile_id uuid,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text,
  p_message text,
  p_source_slug text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_lead_id uuid;
  v_name text := left(trim(coalesce(p_contact_name, '')), 120);
  v_phone text := regexp_replace(coalesce(p_contact_phone, ''), '\D', '', 'g');
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'invalid_name' USING ERRCODE = 'check_violation';
  END IF;
  SELECT owner_user_id INTO v_owner FROM agency_public_profiles
  WHERE id = p_agency_profile_id AND is_published = true;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'agency_not_public' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO leads (broker_id, full_name, phone, email, status, source, notes)
  VALUES (
    v_owner,
    v_name,
    nullif(v_phone, ''),
    nullif(left(trim(coalesce(p_contact_email, '')), 254), ''),
    'new',
    'agency_profile',
    coalesce(nullif(left(trim(coalesce(p_message, '')), 2000), ''), 'פנייה מפרופיל משרד תיווך')
  )
  RETURNING id INTO v_lead_id;
  RETURN v_lead_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_agency_profile_lead(uuid, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_agency_profile_lead(uuid, text, text, text, text, text) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.public_profile_slug_is_available(text, uuid) TO authenticated;