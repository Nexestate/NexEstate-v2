-- DRAFT ONLY — PR #28 — apply in isolated Supabase project only (NOT ynpdtbgmbunntckqmcaf prod).

-- Broker may manage listings for properties they own or have admin/edit share on.
CREATE POLICY marketing_listings_broker_rw ON marketing_listings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM properties p
      WHERE p.id = marketing_listings.property_id
        AND (
          p.broker_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM property_shares ps
            WHERE ps.property_id = p.id
              AND ps.user_id = auth.uid()
              AND ps.permission_level IN ('edit', 'admin')
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM properties p
      WHERE p.id = marketing_listings.property_id
        AND (
          p.broker_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM property_shares ps
            WHERE ps.property_id = p.id
              AND ps.user_id = auth.uid()
              AND ps.permission_level IN ('edit', 'admin')
          )
        )
    )
  );

CREATE POLICY marketing_listing_images_broker_rw ON marketing_listing_images
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM marketing_listings ml
      JOIN properties p ON p.id = ml.property_id
      WHERE ml.id = marketing_listing_images.listing_id
        AND (
          p.broker_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM property_shares ps
            WHERE ps.property_id = p.id
              AND ps.user_id = auth.uid()
              AND ps.permission_level IN ('edit', 'admin')
          )
        )
    )
  );

-- Public read: published listings only (no tenant columns on listing row).
CREATE POLICY marketing_listings_public_read ON marketing_listings
  FOR SELECT
  USING (lifecycle_status = 'published');