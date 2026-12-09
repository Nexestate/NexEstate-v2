-- LOCAL ONLY — collapse duplicate renew_lease_atomic overloads before PR #21 tests.
-- Safe on local DB only. Production does not have this function yet.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'renew_lease_atomic'
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', r.sig);
  END LOOP;
END $$;

\i supabase/draft/sql/20261207120000_lease_renewal_rpc_prep.sql