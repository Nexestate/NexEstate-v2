-- P1: structured marketing attributes (Wave C search foundation)
-- Target: ynpdtbgmbunntckqmcaf (apply via production-apply-sql after PR)

ALTER TABLE public.marketing_listings
  ADD COLUMN IF NOT EXISTS marketing_region text,
  ADD COLUMN IF NOT EXISTS marketing_neighborhood text,
  ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS marketing_listings_attributes_gin
  ON public.marketing_listings USING gin (attributes);

COMMENT ON COLUMN public.marketing_listings.attributes IS
  'Structured listing attrs: amenities tri-state, subtype, commercial fields — filterable, not description-only.';

DROP VIEW IF EXISTS public.public_marketing_listings;

CREATE VIEW public.public_marketing_listings AS
SELECT
  ml.id,
  ml.listing_type,
  ml.title,
  ml.description,
  ml.marketing_city AS city,
  ml.marketing_address AS address,
  ml.marketing_region AS region,
  ml.marketing_neighborhood AS neighborhood,
  ml.marketing_area_sqm AS area_sqm,
  ml.marketing_floor AS floor,
  ml.asking_price,
  ml.vat_mode,
  ml.available_from,
  ml.cover_image_path,
  ml.published_at,
  ml.attributes,
  nullif(trim(p.full_name), '') AS broker_display_name,
  ml.created_by AS broker_user_id
FROM marketing_listings ml
LEFT JOIN profiles p ON p.id = ml.created_by
WHERE ml.lifecycle_status = 'published';

REVOKE ALL ON public.public_marketing_listings FROM anon, authenticated;
GRANT SELECT ON public.public_marketing_listings TO anon, authenticated;