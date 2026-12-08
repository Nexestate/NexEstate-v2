BEGIN;
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES (
  'c1000099-0099-4000-8000-000000000099',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'meta@test.local',
  crypt('x', gen_salt('bf')),
  now(),
  '{}',
  '{"role":"admin","full_name":"Meta Escalator"}'::jsonb,
  now(),
  now()
);
SELECT 'metadata_signup' AS test, role, full_name FROM public.profiles WHERE id = 'c1000099-0099-4000-8000-000000000099';
ROLLBACK;