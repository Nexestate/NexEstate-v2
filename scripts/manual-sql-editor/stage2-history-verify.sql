-- STAGE 2 VERIFY — lease_rental_history — READ ONLY

SELECT json_build_object(
  'history_rows', (SELECT count(*) FROM public.lease_rental_history),
  'leases', (SELECT count(*) FROM public.leases),
  'tenants', (SELECT count(*) FROM public.tenants),
  'units', (SELECT count(*) FROM public.property_units),
  'select_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT'),
  'insert_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT'),
  'update_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE'),
  'delete_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE'),
  'rls_enabled', (
    SELECT c.relrowsecurity FROM pg_class c
    WHERE c.oid = 'public.lease_rental_history'::regclass
  ),
  'trigger_exists', exists(
    SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_update'
  )
) AS verify;

SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS qual, pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy
WHERE polrelid = 'public.lease_rental_history'::regclass
ORDER BY polname;

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'lease_rental_history'
ORDER BY indexname;

-- Expected: history_rows = 0 initially; select_grant true; insert/update/delete false; rls_enabled true
-- lease_rental_history_select_own uses manager_id = auth.uid() OR is_admin() (platform admin read only; no cross-broker)