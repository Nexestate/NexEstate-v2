-- DRAFT ONLY — DO NOT APPLY TO PRODUCTION (ynpdtbgmbunntckqmcaf) without explicit approval.
-- PR: prep/marketing-listings-schema-draft

CREATE TABLE IF NOT EXISTS marketing_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL,
  listing_type text NOT NULL CHECK (listing_type IN ('sale', 'rent')),
  title text NOT NULL,
  description text,
  asking_price numeric,
  visibility text NOT NULL DEFAULT 'draft' CHECK (visibility IN ('draft', 'public', 'paused', 'sold', 'rented')),
  published_at timestamptz,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_listings_property_id_idx ON marketing_listings(property_id);
CREATE INDEX IF NOT EXISTS marketing_listings_unit_id_idx ON marketing_listings(unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS marketing_listings_one_active_per_unit
  ON marketing_listings(unit_id)
  WHERE visibility = 'public' AND unit_id IS NOT NULL;

COMMENT ON TABLE marketing_listings IS 'Marketing ads linked to managed properties/units; no duplicate physical property rows.';

-- RLS (sketch — validate with security review before prod)
ALTER TABLE marketing_listings ENABLE ROW LEVEL SECURITY;

-- Rollback:
-- DROP TABLE IF EXISTS marketing_listings CASCADE;