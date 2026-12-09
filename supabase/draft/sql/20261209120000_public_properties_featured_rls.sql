-- Draft (#47 follow-up) — tighten anon read on properties to match intentional marketing publish.
-- Do NOT apply to production without owner approval.
-- Target: ynpdtbgmbunntckqmcaf (NexEstate production)

DROP POLICY IF EXISTS "Anyone can view public properties" ON properties;

CREATE POLICY "Anyone can view published marketing properties" ON properties
  FOR SELECT USING (
    visibility IN ('public', 'auction')
    AND featured IS TRUE
    AND status IN ('for_sale', 'for_rent')
  );

-- Brokers/shares/admins policies unchanged.