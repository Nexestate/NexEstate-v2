SELECT has_table_privilege('authenticated', 'public.marketing_listings', 'SELECT') AS auth_sel,
       has_table_privilege('authenticated', 'public.marketing_listings', 'INSERT') AS auth_ins,
       has_table_privilege('anon', 'public.marketing_listings', 'SELECT') AS anon_sel;

SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'marketing_listings'
  AND grantee IN ('authenticated', 'anon')
ORDER BY grantee, privilege_type;

SELECT pol.polname, pol.polcmd::text
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'marketing_listings';