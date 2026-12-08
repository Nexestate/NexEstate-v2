-- LOCAL ONLY — PR #7 verification after 20261205120000_profiles_role_guard.sql
-- Expect admin role change: UPDATE 1 or admin_assign_user_role success (not UPDATE 0).

BEGIN;

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('c1000001-0001-4000-8000-000000000011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'buyer7@test.local', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"role":"admin","full_name":"Fake Admin"}', now(), now()),
  ('c1000002-0002-4000-8000-000000000012', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin7@test.local', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"Real Admin"}', now(), now()),
  ('c1000003-0003-4000-8000-000000000013', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'broker7b@test.local', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"Broker B"}', now(), now())
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

DELETE FROM public.profiles WHERE id IN (
  'c1000001-0001-4000-8000-000000000011',
  'c1000002-0002-4000-8000-000000000012',
  'c1000003-0003-4000-8000-000000000013'
);

INSERT INTO public.profiles (id, email, full_name, role)
VALUES
  ('c1000001-0001-4000-8000-000000000011', 'buyer7@test.local', 'Buyer Test', 'buyer'),
  ('c1000002-0002-4000-8000-000000000012', 'admin7@test.local', 'Real Admin', 'admin'),
  ('c1000003-0003-4000-8000-000000000013', 'broker7b@test.local', 'Broker B', 'broker');

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1000001-0001-4000-8000-000000000011', true);
UPDATE public.profiles SET role = 'admin' WHERE id = 'c1000001-0001-4000-8000-000000000011';
SELECT 'self_escalation' AS test, role FROM public.profiles WHERE id = 'c1000001-0001-4000-8000-000000000011';

SELECT set_config('request.jwt.claim.sub', 'c1000002-0002-4000-8000-000000000012', true);
SELECT 'admin_is_admin' AS test, public.is_admin() AS ok;
UPDATE public.profiles SET role = 'partner' WHERE id = 'c1000001-0001-4000-8000-000000000011';
SELECT 'admin_changes_other_update' AS test, role FROM public.profiles WHERE id = 'c1000001-0001-4000-8000-000000000011';

SELECT public.admin_assign_user_role('c1000003-0003-4000-8000-000000000013', 'manager');
SELECT 'admin_rpc_assign' AS test, role FROM public.profiles WHERE id = 'c1000003-0003-4000-8000-000000000013';

SELECT set_config('request.jwt.claim.sub', 'c1000001-0001-4000-8000-000000000011', true);
UPDATE public.profiles SET full_name = 'Hacked' WHERE id = 'c1000003-0003-4000-8000-000000000013';
SELECT 'cross_user_update' AS test, full_name FROM public.profiles WHERE id = 'c1000003-0003-4000-8000-000000000013';

SELECT set_config('request.jwt.claim.sub', 'c1000003-0003-4000-8000-000000000013', true);
UPDATE public.profiles SET role = 'admin' WHERE id = 'c1000003-0003-4000-8000-000000000013';
SELECT 'manager_self_admin_blocked' AS test, role FROM public.profiles WHERE id = 'c1000003-0003-4000-8000-000000000013';

RESET role;
ROLLBACK;