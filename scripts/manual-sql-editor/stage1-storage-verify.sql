-- STAGE 1 VERIFY — Storage helper — READ ONLY
-- Run after stage1-storage-apply.sql succeeds.

SELECT json_build_object(
  'leases', (SELECT count(*) FROM public.leases),
  'tenants', (SELECT count(*) FROM public.tenants),
  'units', (SELECT count(*) FROM public.property_units),
  'storage_objects', (SELECT count(*) FROM storage.objects),
  'helper_exists', exists(
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
  ),
  'helper_security_definer', (
    SELECT p.prosecdef
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
  ),
  'helper_search_path', (
    SELECT pg_get_functiondef(p.oid) LIKE '%search_path = public, pg_temp%'
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'broker_or_agency_media_is_public'
  ),
  'helper_exec_anon', has_function_privilege('anon', 'public.broker_or_agency_media_is_public(text)', 'EXECUTE'),
  'helper_exec_authenticated', has_function_privilege('authenticated', 'public.broker_or_agency_media_is_public(text)', 'EXECUTE'),
  'helper_exec_public_revoked', NOT has_function_privilege('public', 'public.broker_or_agency_media_is_public(text)', 'EXECUTE'),
  'profile_select_authenticated', has_table_privilege('authenticated', 'public.broker_public_profiles', 'SELECT'),
  'profile_select_anon', has_table_privilege('anon', 'public.broker_public_profiles', 'SELECT'),
  'policy_uses_helper', (
    SELECT coalesce(pg_get_expr(polqual, polrelid) LIKE '%broker_or_agency_media_is_public%', false)
    FROM pg_policy
    WHERE polname = 'broker_public_media_public_read'
  )
) AS verify;

SELECT polname, pg_get_expr(polqual, polrelid) AS policy_qual
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'storage' AND c.relname = 'objects' AND pol.polname = 'broker_public_media_public_read';

-- Expected after Stage 1:
-- helper_exists = true, helper_security_definer = true
-- profile_select_* remain false
-- policy_uses_helper = true
-- business counts unchanged from preflight