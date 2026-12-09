SELECT version, name FROM supabase_migrations.schema_migrations WHERE version LIKE '2026120712%' ORDER BY version;
SELECT to_regclass('public.marketing_listings') IS NOT NULL AS marketing_ok;
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND proname IN ('renew_lease_atomic','activate_due_scheduled_leases','renew_lease_with_finance_atomic');