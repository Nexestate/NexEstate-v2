-- STAGE 1 ISOLATION — READ ONLY
-- Target: ynpdtbgmbunntckqmcaf
-- Confirms private import policies stay scoped to the first folder = auth.uid().

SELECT polname, polcmd,
       pg_get_expr(polqual, polrelid) AS using_expr,
       pg_get_expr(polwithcheck, polrelid) AS with_check
FROM pg_policy pol
JOIN pg_class c ON c.oid = pol.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'storage' AND c.relname = 'objects'
  AND polname LIKE 'ai_lease_imports%'
ORDER BY polname;

SELECT id, email, role, is_active
FROM public.profiles
WHERE role IN ('broker', 'admin', 'buyer', 'superadmin')
ORDER BY role, email;
