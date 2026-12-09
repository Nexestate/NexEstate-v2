-- REQUIRES OWNER APPROVAL — see docs/PR_PUBLIC_MARKETING_RLS_APPROVAL.md
-- Target: ynpdtbgmbunntckqmcaf (NexEstate production)

DROP POLICY IF EXISTS "Anyone can view public properties" ON properties;

CREATE POLICY "Anyone can view published marketing properties" ON properties
  FOR SELECT USING (
    visibility IN ('public', 'auction')
    AND featured IS TRUE
    AND status IN ('for_sale', 'for_rent')
  );
