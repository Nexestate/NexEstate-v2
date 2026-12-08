-- LOCAL ONLY integration checks (#21 renew_lease_atomic, #28 marketing unique, #3 idempotency)
\set prev_lease 'f1000001-0001-4000-8000-000000000401'

BEGIN;

-- #21 immediate renewal: previous closes, new active
SELECT public.renew_lease_atomic(
  :'prev_lease'::uuid,
  current_date,
  current_date + 365,
  9000,
  true
) AS new_lease_id \gset

SELECT id, is_active, monthly_rent, start_date
FROM leases WHERE id = :'prev_lease'::uuid OR id = :'new_lease_id';

-- #21 future renewal: previous stays active
INSERT INTO leases (id, property_id, unit_id, tenant_id, manager_id, start_date, end_date, monthly_rent, is_active)
VALUES (
  'f2000002-0002-4000-8000-000000000402',
  'c1000001-0001-4000-8000-000000000101',
  'd1000002-0002-4000-8000-000000000202',
  'e1000001-0001-4000-8000-000000000301',
  'b1000001-0001-4000-8000-000000000001',
  current_date + 10, current_date + 375, 6200, true
) ON CONFLICT (id) DO NOTHING;

SELECT public.renew_lease_atomic(
  'f2000002-0002-4000-8000-000000000402'::uuid,
  current_date + 40,
  current_date + 405,
  6500,
  true
) AS future_new_id \gset

SELECT id, is_active FROM leases WHERE id IN (
  'f2000002-0002-4000-8000-000000000402'::uuid,
  :'future_new_id'::uuid
) ORDER BY start_date;

-- #28 draft listing + duplicate published guard
INSERT INTO marketing_listings (id, property_id, unit_id, listing_type, lifecycle_status, title, asking_price, created_by)
VALUES (
  '01000001-0001-4000-8000-000000000601',
  'c1000001-0001-4000-8000-000000000101',
  'd1000002-0002-4000-8000-000000000202',
  'rent', 'published', 'מודעת דמו 1', 6500,
  'b1000001-0001-4000-8000-000000000001'
) ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  INSERT INTO marketing_listings (property_id, unit_id, listing_type, lifecycle_status, title, asking_price, created_by)
  VALUES (
    'c1000001-0001-4000-8000-000000000101',
    'd1000002-0002-4000-8000-000000000202',
    'rent', 'published', 'מודעת כפולה', 6600,
    'b1000001-0001-4000-8000-000000000001'
  );
  RAISE EXCEPTION 'FAIL: duplicate published allowed';
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'PASS: duplicate published blocked by unique index';
END $$;

-- #28 RLS: partner view-only cannot read broker draft on property A
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'b2000002-0002-4000-8000-000000000002', true);
SELECT count(*)::int AS partner_drafts_visible
FROM marketing_listings
WHERE lifecycle_status = 'draft' AND property_id = 'c1000001-0001-4000-8000-000000000101';

RESET role;

-- #3 idempotency table
INSERT INTO notify_share_deliveries (actor_id, idempotency_key, recipient_email, entity_id)
VALUES (
  'b1000001-0001-4000-8000-000000000001',
  'local-key-1',
  'sharee@test.local',
  'c1000001-0001-4000-8000-000000000101'
) ON CONFLICT (actor_id, idempotency_key) DO NOTHING;

INSERT INTO notify_share_deliveries (actor_id, idempotency_key, recipient_email, entity_id)
VALUES (
  'b1000001-0001-4000-8000-000000000001',
  'local-key-1',
  'sharee@test.local',
  'c1000001-0001-4000-8000-000000000101'
) ON CONFLICT (actor_id, idempotency_key) DO NOTHING;

SELECT count(*)::int AS delivery_rows_for_key
FROM notify_share_deliveries WHERE idempotency_key = 'local-key-1';

COMMIT;