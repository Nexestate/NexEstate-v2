-- HELD. Separate approval. Confirm the active trigger on auth.users before applying.
-- Only the exact repository version of the handler can be replaced.
BEGIN;
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid='public.profiles'::regclass AND t.tgenabled IN ('O','A')
        AND p.proname='claim_pending_invites' AND p.prosrc ILIKE '%UPDATE profiles%')
  THEN RAISE EXCEPTION 'Legacy invitation trigger changes global roles. Review separately'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass
     AND tgname='on_auth_user_created' AND tgfoid='public.handle_new_user()'::regprocedure AND tgenabled IN ('O','A') AND tgtype=5)
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.handle_new_user()'::regprocedure
        AND prosecdef AND proconfig = ARRAY['search_path=public']
        AND btrim(replace(prosrc,chr(13),''),chr(10)) = $original$DECLARE
  v_requested TEXT := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');
  v_role public.user_role := 'buyer';
BEGIN
  IF v_requested IN (
    'broker', 'developer', 'owner', 'buyer', 'investor', 'manager', 'receiver', 'partner'
  ) THEN
    v_role := v_requested::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''),
      ''
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;$original$)
  THEN RAISE EXCEPTION 'Unexpected signup trigger. Review separately'; END IF;
END $guard$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested TEXT := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');
  v_role public.user_role := 'buyer';
BEGIN
  IF v_requested IN (
    'broker', 'developer', 'owner', 'buyer', 'investor', 'manager', 'receiver'
  ) THEN
    v_role := v_requested::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''),
      ''
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

-- Existing invitation handling and profile data are untouched.
DO $check$
BEGIN
  IF NOT (SELECT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.handle_new_user()'::regprocedure
  AND prosecdef AND proconfig=ARRAY['search_path=public']
  AND btrim(replace(prosrc,chr(13),''),chr(10))=$expected$DECLARE
  v_requested TEXT := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');
  v_role public.user_role := 'buyer';
BEGIN
  IF v_requested IN (
    'broker', 'developer', 'owner', 'buyer', 'investor', 'manager', 'receiver'
  ) THEN
    v_role := v_requested::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''),
      ''
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;$expected$
  AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgfoid=pg_proc.oid
      AND tgenabled IN ('O','A') AND tgtype=5)))
  THEN RAISE EXCEPTION 'Signup verification failed'; END IF;
END $check$;
COMMIT;

SELECT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.handle_new_user()'::regprocedure
  AND prosecdef AND proconfig=ARRAY['search_path=public']
  AND btrim(replace(prosrc,chr(13),''),chr(10))=$expected$DECLARE
  v_requested TEXT := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');
  v_role public.user_role := 'buyer';
BEGIN
  IF v_requested IN (
    'broker', 'developer', 'owner', 'buyer', 'investor', 'manager', 'receiver'
  ) THEN
    v_role := v_requested::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''),
      ''
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;$expected$
  AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgfoid=pg_proc.oid
      AND tgenabled IN ('O','A') AND tgtype=5)) AS signup_guard_ok;
