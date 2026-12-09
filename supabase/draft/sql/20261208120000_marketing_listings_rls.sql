-- DRAFT PR #28 — local/isolated only. property_shares column is shared_with (not user_id).

CREATE POLICY marketing_listings_broker_rw ON marketing_listings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM properties p
      WHERE p.id = marketing_listings.property_id
        AND (
          p.broker_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM property_shares ps
            WHERE ps.property_id = p.id
              AND ps.shared_with = auth.uid()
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
              AND ps.shared_with = auth.uid()
              AND ps.permission_level IN ('edit', 'admin')
          )
        )
    )
  );

CREATE POLICY marketing_listing_images_broker_rw ON marketing_listing_images
  FOR ALL
  TO authenticated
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
              AND ps.shared_with = auth.uid()
              AND ps.permission_level IN ('edit', 'admin')
          )
        )
    )
  );

CREATE POLICY marketing_listings_public_read ON marketing_listings
  FOR SELECT
  TO anon, authenticated
  USING (lifecycle_status = 'published');