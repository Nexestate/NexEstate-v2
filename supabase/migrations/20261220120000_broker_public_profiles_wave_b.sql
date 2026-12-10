-- Phase 10 Wave B (foundation): פרופיל ציבורי למתווך + משרד תיווך — פרטי עד לפרסום מפורש
-- Target: NexEstate ynpdtbgmbunntckqmcaf

CREATE TABLE IF NOT EXISTS broker_public_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  headline text,
  bio text,
  specialties text[] NOT NULL DEFAULT '{}',
  service_areas text[] NOT NULL DEFAULT '{}',
  phone_public text,
  email_public text,
  whatsapp_e164 text,
  avatar_storage_path text,
  logo_storage_path text,
  show_active_listings boolean NOT NULL DEFAULT true,
  show_property_videos boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  seo_title text,
  seo_description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT broker_public_slug_format CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])?$')
);

CREATE INDEX IF NOT EXISTS broker_public_profiles_user_idx ON broker_public_profiles(user_id);

CREATE TABLE IF NOT EXISTS agency_public_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  agency_name text NOT NULL,
  headline text,
  bio text,
  specialties text[] NOT NULL DEFAULT '{}',
  service_areas text[] NOT NULL DEFAULT '{}',
  phone_public text,
  email_public text,
  whatsapp_e164 text,
  logo_storage_path text,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  seo_title text,
  seo_description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agency_public_slug_format CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])?$')
);

CREATE INDEX IF NOT EXISTS agency_public_profiles_owner_idx ON agency_public_profiles(owner_user_id);

ALTER TABLE broker_public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE agency_public_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS broker_public_profiles_owner_rw ON broker_public_profiles;
CREATE POLICY broker_public_profiles_owner_rw ON broker_public_profiles
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS agency_public_profiles_owner_rw ON agency_public_profiles;
CREATE POLICY agency_public_profiles_owner_rw ON agency_public_profiles
  FOR ALL TO authenticated
  USING ((select auth.uid()) = owner_user_id)
  WITH CHECK ((select auth.uid()) = owner_user_id);

CREATE OR REPLACE VIEW public.public_broker_profiles AS
SELECT
  bpp.id,
  bpp.user_id AS broker_user_id,
  bpp.slug,
  bpp.headline,
  bpp.bio,
  bpp.specialties,
  bpp.service_areas,
  bpp.phone_public,
  bpp.email_public,
  bpp.whatsapp_e164,
  bpp.avatar_storage_path,
  bpp.logo_storage_path,
  bpp.show_active_listings,
  bpp.show_property_videos,
  bpp.published_at,
  bpp.seo_title,
  bpp.seo_description,
  nullif(trim(p.full_name), '') AS display_name
FROM broker_public_profiles bpp
JOIN profiles p ON p.id = bpp.user_id
WHERE bpp.is_published = true;

CREATE OR REPLACE VIEW public.public_agency_profiles AS
SELECT
  ap.id,
  ap.slug,
  ap.agency_name,
  ap.headline,
  ap.bio,
  ap.specialties,
  ap.service_areas,
  ap.phone_public,
  ap.email_public,
  ap.whatsapp_e164,
  ap.logo_storage_path,
  ap.published_at,
  ap.seo_title,
  ap.seo_description
FROM agency_public_profiles ap
WHERE ap.is_published = true;

REVOKE ALL ON public.public_broker_profiles FROM anon, authenticated;
REVOKE ALL ON public.public_agency_profiles FROM anon, authenticated;
GRANT SELECT ON public.public_broker_profiles TO anon, authenticated;
GRANT SELECT ON public.public_agency_profiles TO anon, authenticated;

-- לידים מפרופיל ציבורי → CRM (שיוך למתווך/משרד)
CREATE TABLE IF NOT EXISTS broker_profile_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  agency_profile_id uuid REFERENCES agency_public_profiles(id) ON DELETE SET NULL,
  contact_name text NOT NULL,
  contact_phone text,
  contact_email text,
  message text,
  source_slug text,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS broker_profile_leads_broker_idx ON broker_profile_leads(broker_user_id, created_at DESC);

ALTER TABLE broker_profile_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS broker_profile_leads_owner_read ON broker_profile_leads;
CREATE POLICY broker_profile_leads_owner_read ON broker_profile_leads
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = broker_user_id);

DROP POLICY IF EXISTS broker_profile_leads_anon_insert ON broker_profile_leads;
CREATE POLICY broker_profile_leads_anon_insert ON broker_profile_leads
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    broker_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM broker_public_profiles bpp
      WHERE bpp.user_id = broker_profile_leads.broker_user_id AND bpp.is_published = true
    )
  );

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
  v_name text := left(trim(coalesce(p_contact_name, '')), 120);
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'invalid_name' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM broker_public_profiles WHERE user_id = p_broker_user_id AND is_published = true
  ) THEN
    RAISE EXCEPTION 'broker_not_public' USING ERRCODE = 'check_violation';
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
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_broker_profile_lead(uuid, text, text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_broker_profile_lead(uuid, text, text, text, text, text, jsonb) TO anon, authenticated;