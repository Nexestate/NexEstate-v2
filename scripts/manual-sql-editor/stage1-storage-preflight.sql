-- STAGE 1 PREFLIGHT — Storage helper — READ ONLY
-- Project: ynpdtbgmbunntckqmcaf only. Run before stage1-storage-apply.sql.

SELECT current_database() AS db,
       inet_server_addr() AS server,
       version() AS pg_version;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE version IN (
  '20261219130000',
  '20261219120000'
)
ORDER BY version;

SELECT json_build_object(
  'leases', (SELECT count(*) FROM public.leases),
  'tenants', (SELECT count(*) FROM public.tenants),
  'units', (SELECT count(*) FROM public.property_units),
  'storage_objects', (SELECT count(*) FROM storage.objects),
  'ai_lease_imports_objects', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-lease-imports'),
  'broker_public_media_objects', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'broker-public-media'),
  'helper_exists', exists(
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
  ),
  'broker_public_media_user_id_exists', exists(
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'broker_public_media_user_id'
  ),
  'profile_select_authenticated', has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT'),
  'profile_select_anon', has_table_privilege('anon', 'public.broker_public_profiles', 'SELECT'),
  'agency_select_authenticated', has_table_privilege('authenticated', 'public.agency_public_profiles', 'SELECT'),
  'policy_uses_direct_profile_select', (
    SELECT coalesce(pg_get_expr(polqual, polrelid) LIKE '%broker_public_profiles%', false)
    FROM pg_policy
    WHERE polname = 'broker_public_media_public_read'
  )
) AS preflight;

SELECT polname,
       pg_get_expr(polqual, polrelid) AS policy_qual
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'storage'
  AND c.relname = 'objects'
  AND pol.polname IN (
    'broker_public_media_public_read',
    'ai_lease_imports_select_own',
    'ai_lease_imports_insert_own'
  )
ORDER BY polname;

-- Expected before Stage 1:
-- helper_exists = false
-- profile_select_* = false
-- policy_uses_direct_profile_select = true
-- Baseline (owner-verified 23.12.2026): leases 29, tenants 31, units 30, storage_objects 12
-- version 20261219130000 must NOT already be in schema_migrations
-- Before apply: complete point export per docs/STORAGE_POLICY_POINT_EXPORT_HE.md (development policy; full commercial backup deferred to launch)