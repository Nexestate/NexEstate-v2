-- Manual RLS checks (isolated DB after DRAFT migration) — NOT for production users.

-- Broker A should not read broker B draft listings
-- SET request.jwt.claim.sub = '<broker-b-uuid>';
-- SELECT * FROM marketing_listings WHERE lifecycle_status = 'draft'; expect 0 rows from other brokers

-- Public should see only published rows without tenant columns
-- SELECT id, title, asking_price, lifecycle_status FROM marketing_listings WHERE lifecycle_status = 'published';