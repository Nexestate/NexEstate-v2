-- DRAFT PR #28 — local only. Target prod ynpdtbgmbunntckqmcaf requires explicit owner approval.
-- Depends on DRAFT_20261207120000 + DRAFT_20261208120000.
-- Server-side guarantees: unit-only publish, no managed property mutation, public data via safe view only,
-- auto-pause when unit stops being available, idempotent + rate-limited public lead intake.

-- ─── Access helper ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.can_manage_marketing_property(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.owns_property(p_property_id)
      OR public.has_property_share(p_property_id, 'edit')
      OR public.is_admin();
$$;

CREATE OR REPLACE FUNCTION public.can_manage_marketing_listing(p_listing_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM marketing_listings ml
    WHERE ml.id = p_listing_id
      AND public.can_manage_marketing_property(ml.property_id)
  );
$$;

-- ─── Policies: managers only on base tables (public reads go through views) ──
DROP POLICY IF EXISTS marketing_listings_public_read ON marketing_listings;
DROP POLICY IF EXISTS marketing_listings_broker_rw ON marketing_listings;
DROP POLICY IF EXISTS marketing_listing_images_broker_rw ON marketing_listing_images;
DROP POLICY IF EXISTS marketing_listings_manager_rw ON marketing_listings;
DROP POLICY IF EXISTS marketing_listing_images_manager_rw ON marketing_listing_images;

CREATE POLICY marketing_listings_manager_rw ON marketing_listings
  FOR ALL TO authenticated
  USING (public.can_manage_marketing_property(property_id))
  WITH CHECK (public.can_manage_marketing_property(property_id));

CREATE POLICY marketing_listing_images_manager_rw ON marketing_listing_images
  FOR ALL TO authenticated
  USING (public.can_manage_marketing_listing(listing_id))
  WITH CHECK (public.can_manage_marketing_listing(listing_id));

-- ─── Lifecycle guard ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.marketing_listings_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_unit property_units%ROWTYPE;
  v_becoming_published boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.property_id IS DISTINCT FROM OLD.property_id OR NEW.unit_id IS DISTINCT FROM OLD.unit_id THEN
      RAISE EXCEPTION 'marketing_listing_target_immutable' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF NEW.unit_id IS NOT NULL THEN
    SELECT * INTO v_unit FROM property_units WHERE id = NEW.unit_id;
    IF NOT FOUND OR v_unit.property_id <> NEW.property_id THEN
      RAISE EXCEPTION 'marketing_listing_unit_property_mismatch' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_becoming_published := NEW.lifecycle_status = 'published'
    AND (TG_OP = 'INSERT' OR OLD.lifecycle_status IS DISTINCT FROM 'published');

  IF v_becoming_published THEN
    IF NEW.unit_id IS NULL THEN
      RAISE EXCEPTION 'marketing_listing_unit_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_unit.unit_status <> 'available' THEN
      RAISE EXCEPTION 'marketing_listing_unit_not_available' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
      SELECT 1 FROM leases l
      WHERE l.unit_id = NEW.unit_id
        AND l.is_active
        AND l.start_date <= CURRENT_DATE
        AND l.end_date >= CURRENT_DATE
    ) THEN
      RAISE EXCEPTION 'marketing_listing_unit_has_active_lease' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.title IS NULL OR length(trim(NEW.title)) < 3 THEN
      RAISE EXCEPTION 'marketing_listing_title_required' USING ERRCODE = 'P0001';
    END IF;
    NEW.published_at := now();
    NEW.paused_at := NULL;
    NEW.removed_at := NULL;
  ELSIF NEW.lifecycle_status = 'paused' AND (TG_OP = 'INSERT' OR OLD.lifecycle_status <> 'paused') THEN
    NEW.paused_at := now();
  ELSIF NEW.lifecycle_status = 'removed' AND (TG_OP = 'INSERT' OR OLD.lifecycle_status <> 'removed') THEN
    NEW.removed_at := now();
  END IF;

  IF TG_OP = 'INSERT' AND NEW.created_by IS NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketing_listings_guard_trg ON marketing_listings;
CREATE TRIGGER marketing_listings_guard_trg
  BEFORE INSERT OR UPDATE ON marketing_listings
  FOR EACH ROW EXECUTE FUNCTION public.marketing_listings_guard();

-- Unit became occupied / reserved / maintenance → pause its published ads (never touches properties).
CREATE OR REPLACE FUNCTION public.marketing_listings_pause_on_unit_unavailable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.unit_status <> 'available' AND OLD.unit_status IS DISTINCT FROM NEW.unit_status THEN
    UPDATE marketing_listings
      SET lifecycle_status = 'paused'
      WHERE unit_id = NEW.id AND lifecycle_status = 'published';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS property_units_pause_marketing_trg ON property_units;
CREATE TRIGGER property_units_pause_marketing_trg
  AFTER UPDATE OF unit_status ON property_units
  FOR EACH ROW EXECUTE FUNCTION public.marketing_listings_pause_on_unit_unavailable();

-- ─── Public read models (no property_id, created_by, contact, management data) ──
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
  ml.published_at
FROM marketing_listings ml
WHERE ml.lifecycle_status = 'published';

CREATE OR REPLACE VIEW public.public_marketing_listing_images AS
SELECT i.id, i.listing_id, i.storage_path, i.sort_order
FROM marketing_listing_images i
JOIN marketing_listings ml ON ml.id = i.listing_id
WHERE ml.lifecycle_status = 'published';

REVOKE ALL ON public.public_marketing_listings FROM anon, authenticated;
REVOKE ALL ON public.public_marketing_listing_images FROM anon, authenticated;
GRANT SELECT ON public.public_marketing_listings TO anon, authenticated;
GRANT SELECT ON public.public_marketing_listing_images TO anon, authenticated;

-- ─── Storage: private bucket; anon may read only images of published listings ──
INSERT INTO storage.buckets (id, name, public)
VALUES ('marketing-listing-images', 'marketing-listing-images', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS marketing_listing_images_public_read ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_images_manager_insert ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_images_manager_update ON storage.objects;
DROP POLICY IF EXISTS marketing_listing_images_manager_delete ON storage.objects;

CREATE OR REPLACE FUNCTION public.marketing_storage_listing_id(p_name text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN (storage.foldername(p_name))[1]::uuid;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

-- Definer: anon has no RLS access to marketing_listings, so the check cannot be an inline subquery.
CREATE OR REPLACE FUNCTION public.marketing_listing_is_published(p_listing_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM marketing_listings WHERE id = p_listing_id AND lifecycle_status = 'published'
  );
$$;

CREATE POLICY marketing_listing_images_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'marketing-listing-images'
    AND (
      public.marketing_listing_is_published(public.marketing_storage_listing_id(name))
      OR public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
    )
  );

CREATE POLICY marketing_listing_images_manager_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'marketing-listing-images'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

CREATE POLICY marketing_listing_images_manager_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'marketing-listing-images'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

CREATE POLICY marketing_listing_images_manager_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'marketing-listing-images'
    AND public.can_manage_marketing_listing(public.marketing_storage_listing_id(name))
  );

-- ─── Leads: additive linkage ────────────────────────────────────────────────
ALTER TABLE leads ADD COLUMN IF NOT EXISTS marketing_listing_id uuid REFERENCES marketing_listings(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_leads_marketing_listing ON leads(marketing_listing_id, created_at DESC);

-- Public lead intake: same contact on same listing within 24h returns the existing lead (idempotent).
CREATE OR REPLACE FUNCTION public.submit_marketing_listing_lead(
  p_listing_id uuid,
  p_full_name text,
  p_phone text,
  p_email text DEFAULT NULL,
  p_message text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing marketing_listings%ROWTYPE;
  v_broker uuid;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
  v_existing uuid;
  v_recent int;
  v_id uuid;
BEGIN
  SELECT * INTO v_listing FROM marketing_listings WHERE id = p_listing_id AND lifecycle_status = 'published';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'listing_not_available' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'invalid_name' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_phone) < 9 OR length(v_phone) > 15 THEN
    RAISE EXCEPTION 'invalid_phone' USING ERRCODE = 'P0001';
  END IF;
  IF p_email IS NOT NULL AND p_email <> '' AND p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'invalid_email' USING ERRCODE = 'P0001';
  END IF;

  SELECT id INTO v_existing FROM leads
  WHERE marketing_listing_id = p_listing_id
    AND regexp_replace(phone, '\D', '', 'g') = v_phone
    AND created_at > now() - interval '24 hours'
  ORDER BY created_at DESC
  LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT count(*) INTO v_recent FROM leads
  WHERE marketing_listing_id = p_listing_id AND created_at > now() - interval '10 minutes';
  IF v_recent >= 20 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  SELECT coalesce(p.broker_id, p.owner_id, v_listing.created_by) INTO v_broker
  FROM properties p WHERE p.id = v_listing.property_id;
  IF v_broker IS NULL THEN
    RAISE EXCEPTION 'listing_owner_missing' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO leads (broker_id, property_id, unit_id, marketing_listing_id, full_name, phone, email, status, source, interest, notes)
  VALUES (
    v_broker,
    v_listing.property_id,
    v_listing.unit_id,
    v_listing.id,
    v_name,
    v_phone,
    nullif(trim(coalesce(p_email, '')), ''),
    'new',
    'marketing_listing',
    v_listing.listing_type,
    left(nullif(trim(coalesce(p_message, '')), ''), 2000)
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_marketing_listing_lead(uuid, text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.submit_marketing_listing_lead(uuid, text, text, text, text) TO anon, authenticated;

-- Rollback (manual):
-- DROP FUNCTION IF EXISTS public.submit_marketing_listing_lead(uuid, text, text, text, text);
-- DROP VIEW IF EXISTS public.public_marketing_listing_images; DROP VIEW IF EXISTS public.public_marketing_listings;
-- DROP TRIGGER IF EXISTS property_units_pause_marketing_trg ON property_units;
-- DROP TRIGGER IF EXISTS marketing_listings_guard_trg ON marketing_listings;
-- ALTER TABLE leads DROP COLUMN IF EXISTS marketing_listing_id, DROP COLUMN IF EXISTS unit_id;
