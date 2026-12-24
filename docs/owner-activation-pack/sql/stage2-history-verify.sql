-- STAGE 2 VERIFY — lease_rental_history — READ ONLY
-- Export each result grid to CSV. Stop if any expected value fails.

SELECT 'history_rows' AS check_name,
       (SELECT count(*)::text FROM public.lease_rental_history) AS actual,
       '0' AS expected
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'select_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'SELECT')::text, 'true'
UNION ALL
SELECT 'insert_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'INSERT')::text, 'false'
UNION ALL
SELECT 'update_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'UPDATE')::text, 'false'
UNION ALL
SELECT 'delete_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'DELETE')::text, 'false'
UNION ALL
SELECT 'truncate_grant', has_table_privilege('authenticated', 'public.lease_rental_history', 'TRUNCATE')::text, 'false'
UNION ALL
SELECT 'anon_select', has_table_privilege('anon', 'public.lease_rental_history', 'SELECT')::text, 'false'
UNION ALL
SELECT 'public_table_acl_empty',
       (
         NOT EXISTS (
           SELECT 1
           FROM pg_class c
           CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS a
           WHERE c.oid = 'public.lease_rental_history'::regclass
             AND a.grantee = 0
         )
       )::text,
       'true'
UNION ALL
SELECT 'rls_enabled', (
  SELECT c.relrowsecurity::text FROM pg_class c
  WHERE c.oid = 'public.lease_rental_history'::regclass
), 'true'
UNION ALL
SELECT 'update_delete_trigger', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_update' AND NOT tgisinternal
)::text, 'true'
UNION ALL
SELECT 'truncate_trigger', exists(
  SELECT 1 FROM pg_trigger WHERE tgname = 'lease_rental_history_no_truncate' AND NOT tgisinternal
)::text, 'true'
UNION ALL
SELECT 'forbid_search_path_ok',
       coalesce((
         SELECT 'search_path=public, pg_temp' = ANY (p.proconfig)
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'lease_rental_history_forbid_mutation'
       ), false)::text,
       'true'
UNION ALL
SELECT 'payload_hash_column',
       exists(
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'lease_rental_history'
           AND column_name = 'payload_hash'
       )::text,
       'true';

SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS qual, pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy
WHERE polrelid = 'public.lease_rental_history'::regclass
ORDER BY polname;

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'lease_rental_history'
ORDER BY indexname;
