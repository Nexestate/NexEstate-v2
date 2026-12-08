-- LOCAL: allowlisted signup roles vs blocked admin in metadata
BEGIN;
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('c1000101-0101-4000-8000-000000000101', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'broker-signup@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{"role":"broker","full_name":"Broker Signup"}'::jsonb, now(), now()),
  ('c1000102-0102-4000-8000-000000000102', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fake-admin@test.local', crypt('x', gen_salt('bf')), now(), '{}', '{"role":"admin","full_name":"Fake"}'::jsonb, now(), now())
ON CONFLICT (id) DO UPDATE SET raw_user_meta_data = EXCLUDED.raw_user_meta_data;

SELECT 'broker_signup' AS test, role::text FROM profiles WHERE id = 'c1000101-0101-4000-8000-000000000101';
SELECT 'admin_blocked' AS test, role::text FROM profiles WHERE id = 'c1000102-0102-4000-8000-000000000102';
ROLLBACK;