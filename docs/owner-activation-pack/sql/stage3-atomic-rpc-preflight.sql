-- STAGE 3 PREFLIGHT — atomic persist RPCs — READ ONLY
-- Requires Stage 2 applied. Export each result grid to CSV.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261223160000', '20261223170000', '20261224120000')
ORDER BY version;

SELECT 'stage2_recorded' AS check_name,
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223160000')::text AS actual,
       'true' AS expected
UNION ALL
SELECT 'history_table_exists',
       (to_regclass('public.lease_rental_history') IS NOT NULL)::text,
       'true'
UNION ALL
SELECT 'apply_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
)::text, 'false'
UNION ALL
SELECT 'correct_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'correct_lease_import_atomic'
)::text, 'false'
UNION ALL
SELECT 'activate_rpc_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_lease_atomic'
)::text, 'false'
UNION ALL
SELECT 'persist_gate_exists',
       (to_regclass('public.lease_persist_runtime') IS NOT NULL)::text,
       'false'
UNION ALL
SELECT 'ban_helper_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'admin_is_user_banned'
)::text, 'true'
UNION ALL
SELECT 'owns_property_exists', exists(
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'owns_property'
)::text, 'true'
UNION ALL
SELECT 'payload_hash_column',
       exists(
         SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'lease_rental_history'
           AND column_name = 'payload_hash'
       )::text,
       'true'
UNION ALL
SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
UNION ALL
SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
UNION ALL
SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
UNION ALL
SELECT 'stage3_recorded',
       exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261223170000')::text,
       'false';

SELECT t.typname AS enum_name, e.enumlabel, e.enumsortorder
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname IN ('tenant_type', 'tenant_status', 'finance_rent_amount_basis')
ORDER BY t.typname, e.enumsortorder;
