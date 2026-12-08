-- LOCAL ONLY: synthetic portfolio for P0 / #21 / #28 (127.0.0.1:54422)
BEGIN;

-- Roles / users
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('b1000001-0001-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'broker.local@test', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"מתווך מקומי"}', now(), now()),
  ('b2000002-0002-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'partner.local@test', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"שותף מקומי"}', now(), now()),
  ('b3000003-0003-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'buyer.local@test', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"רוכש מקומי"}', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, email, full_name, role)
VALUES
  ('b1000001-0001-4000-8000-000000000001', 'broker.local@test', 'מתווך מקומי', 'broker'),
  ('b2000002-0002-4000-8000-000000000002', 'partner.local@test', 'שותף מקומי', 'partner'),
  ('b3000003-0003-4000-8000-000000000003', 'buyer.local@test', 'רוכש מקומי', 'buyer')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, full_name = EXCLUDED.full_name;

INSERT INTO public.properties (id, broker_id, owner_id, title, address, city, kind, status, visibility, price)
VALUES
  ('c1000001-0001-4000-8000-000000000101', 'b1000001-0001-4000-8000-000000000001', NULL, 'בניין דמו א׳', 'רחוב הבדיקה 1', 'תל אביב', 'office', 'for_rent', 'private', 0),
  ('c1000002-0002-4000-8000-000000000102', 'b1000001-0001-4000-8000-000000000001', NULL, 'בניין דמו ב׳', 'רחוב השותף 2', 'חיפה', 'office', 'for_rent', 'private', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.property_shares (property_id, shared_with, shared_by, permission_level)
VALUES ('c1000002-0002-4000-8000-000000000102', 'b2000002-0002-4000-8000-000000000002', 'b1000001-0001-4000-8000-000000000001', 'view')
ON CONFLICT (property_id, shared_with) DO NOTHING;

INSERT INTO public.property_units (id, property_id, unit_number, floor, area_sqm, monthly_rent, unit_status, unit_type)
VALUES
  ('d1000001-0001-4000-8000-000000000201', 'c1000001-0001-4000-8000-000000000101', '101', 1, 85, 8500, 'occupied', 'office'),
  ('d1000002-0002-4000-8000-000000000202', 'c1000001-0001-4000-8000-000000000101', '102', 1, 60, 6200, 'available', 'office'),
  ('d1000003-0003-4000-8000-000000000203', 'c1000002-0002-4000-8000-000000000102', '201', 2, 70, 7000, 'available', 'office')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.tenants (id, manager_id, full_name, phone, email, status, tenant_type, document_files)
VALUES
  ('e1000001-0001-4000-8000-000000000301', 'b1000001-0001-4000-8000-000000000001', 'דייר דמו א׳', '0500000001', 'tenant.local@test', 'active', 'company', '[{"id":"doc-1","name":"חוזה.pdf","category":"lease"}]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.leases (id, property_id, unit_id, tenant_id, manager_id, start_date, end_date, monthly_rent, include_vat, vat_rate, is_active)
VALUES
  ('f1000001-0001-4000-8000-000000000401', 'c1000001-0001-4000-8000-000000000101', 'd1000001-0001-4000-8000-000000000201', 'e1000001-0001-4000-8000-000000000301', 'b1000001-0001-4000-8000-000000000001', current_date - 300, current_date + 25, 8500, true, 17, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.lease_payments (lease_id, due_date, payment_date, amount, payment_status, payment_method)
VALUES
  ('f1000001-0001-4000-8000-000000000401', date_trunc('month', current_date)::date, current_date - 5, 8500, 'paid', 'transfer'),
  ('f1000001-0001-4000-8000-000000000401', (date_trunc('month', current_date) + interval '1 month')::date, current_date, 8500, 'pending', 'transfer');

INSERT INTO public.signing_links (id, property_id, broker_id, token, status, expires_at, client_name)
VALUES (
  'a1000001-0001-4000-8000-000000000501',
  'c1000001-0001-4000-8000-000000000101',
  'b1000001-0001-4000-8000-000000000001',
  'local-test-sign-token-001',
  'pending',
  now() + interval '7 days',
  'חותם דמו'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.leads (id, property_id, broker_id, full_name, phone, email, status, source)
VALUES (
  gen_random_uuid(),
  'c1000001-0001-4000-8000-000000000101',
  'b1000001-0001-4000-8000-000000000001',
  'ליד דמו ממודעה',
  '0500000999',
  'lead.local@test',
  'new',
  'marketing_listing'
) ON CONFLICT DO NOTHING;

COMMIT;

SELECT 'seed_ok' AS status,
  (SELECT count(*) FROM properties) AS properties,
  (SELECT count(*) FROM property_units) AS units,
  (SELECT count(*) FROM leases WHERE is_active) AS active_leases;