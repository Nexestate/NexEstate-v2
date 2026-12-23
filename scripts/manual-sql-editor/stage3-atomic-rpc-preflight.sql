-- STAGE 3 PREFLIGHT — atomic persist RPCs — READ ONLY
-- Requires Stage 2 (lease_rental_history) applied.

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version = '20261223170000';

SELECT json_build_object(
  'history_table_exists', to_regclass('public.lease_rental_history') IS NOT NULL,
  'apply_rpc_exists', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'apply_lease_import_atomic'
  ),
  'correct_rpc_exists', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'correct_lease_import_atomic'
  ),
  'activate_rpc_exists', exists(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'activate_due_future_lease_atomic'
  ),
  'tenant_type_labels', (
    SELECT json_agg(e.enumlabel ORDER BY e.enumsortorder)
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'tenant_type'
  ),
  'tenant_status_labels', (
    SELECT json_agg(e.enumlabel ORDER BY e.enumsortorder)
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'tenant_status'
  ),
  'rent_basis_labels', (
    SELECT json_agg(e.enumlabel ORDER BY e.enumsortorder)
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'finance_rent_amount_basis'
  )
) AS preflight;

-- Expected: history_table_exists true; all three RPCs false before apply