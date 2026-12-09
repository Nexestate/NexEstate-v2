-- LOCAL ONLY (127.0.0.1:54422) — synthetic users, no PII
\set buyer_id 'a1000001-0001-4000-8000-000000000001'
\set admin_id 'a2000002-0002-4000-8000-000000000002'

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (:'buyer_id'::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'buyer-local@test.nexestate', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"Broker Local"}', now(), now()),
  (:'admin_id'::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin-local@test.nexestate', crypt('LocalTest!2026', gen_salt('bf')), now(), '{}', '{"full_name":"Admin Local"}', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, email, full_name, role)
VALUES
  (:'buyer_id'::uuid, 'buyer-local@test.nexestate', 'Broker Local', 'broker'),
  (:'admin_id'::uuid, 'admin-local@test.nexestate', 'Admin Local', 'admin')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;

-- Simulate JWT as broker: role self-escalation should revert (trigger + WITH CHECK)
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claim.sub', :'buyer_id', true);

UPDATE public.profiles SET role = 'admin' WHERE id = :'buyer_id'::uuid;

SELECT id, role AS role_after_escalation_attempt
FROM public.profiles
WHERE id = :'buyer_id'::uuid;