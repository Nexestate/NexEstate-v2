-- DRAFT ONLY — DO NOT APPLY TO PRODUCTION (ynpdtbgmbunntckqmcaf) without explicit approval.
-- Branch: prep/marketing-listings-schema-draft (PR #28 Draft)

CREATE TABLE IF NOT EXISTS marketing_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL,
  listing_type text NOT NULL CHECK (listing_type IN ('sale', 'rent')),
  lifecycle_status text NOT NULL DEFAULT 'draft' CHECK (
    lifecycle_status IN ('draft', 'ready', 'published', 'paused', 'removed', 'sold', 'rented')
  ),
  title text NOT NULL,
  description text,
  marketing_city text,
  marketing_address text,
  marketing_area_sqm numeric,
  marketing_floor integer,
  asking_price numeric,
  vat_mode text CHECK (vat_mode IN ('including', 'excluding', 'exempt')),
  available_from date,
  contact_profile_id uuid REFERENCES profiles(id),
  cover_image_path text,
  published_at timestamptz,
  paused_at timestamptz,
  removed_at timestamptz,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT marketing_listings_unit_required_for_rent CHECK (
    listing_type <> 'rent' OR unit_id IS NOT NULL
  )
);

CREATE TABLE IF NOT EXISTS marketing_listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES marketing_listings(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_listings_property_id_idx ON marketing_listings(property_id);
CREATE INDEX IF NOT EXISTS marketing_listings_unit_id_idx ON marketing_listings(unit_id);
CREATE INDEX IF NOT EXISTS marketing_listings_lifecycle_idx ON marketing_listings(lifecycle_status);

CREATE UNIQUE INDEX IF NOT EXISTS marketing_listings_one_published_per_unit
  ON marketing_listings(unit_id, listing_type)
  WHERE lifecycle_status = 'published' AND unit_id IS NOT NULL;

COMMENT ON TABLE marketing_listings IS 'Marketing ads linked to managed properties/units; does not duplicate properties rows or mutate lease/unit rent.';
COMMENT ON COLUMN marketing_listings.asking_price IS 'Marketing ask price only — never sync to leases.monthly_rent or property_units.monthly_rent.';

ALTER TABLE marketing_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_listing_images ENABLE ROW LEVEL SECURITY;

-- RLS sketch (implement + pgTAP in isolated env before prod):
-- SELECT/INSERT/UPDATE: broker with property access (owner/share admin) via property_id.
-- No tenant PII columns on marketing_listings.
-- Public read: lifecycle_status = 'published' AND property visibility allows marketing.

-- Rollback (manual):
-- DROP TABLE IF EXISTS marketing_listing_images CASCADE;
-- DROP TABLE IF EXISTS marketing_listings CASCADE;
