SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'clients'
  AND column_name = 'matching_preferences'
UNION ALL
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name = 'client_listing_offers';