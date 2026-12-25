-- Read only. Target ynpdtbgmbunntckqmcaf. Review all results before approval.
SELECT (SELECT count(*) FROM public.leases) AS leases, (SELECT count(*) FROM public.tenants) AS tenants,
       (SELECT count(*) FROM public.property_units) AS units,
       (SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton) AS writes_enabled;
SELECT tgname, tgenabled, pg_get_functiondef(tgfoid) AS handler
FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal;
SELECT id, public FROM storage.buckets WHERE id IN ('documents', 'agreements-pdf', 'tenant-documents') OR id = 'signed-contracts';
SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' ORDER BY policyname;
SELECT bucket_id, count(*) AS objects,
       count(*) FILTER (WHERE split_part(name, '/', 1) !~* '^[0-9a-f-]{36}$'
          OR (bucket_id = 'tenant-documents' AND NOT EXISTS (
              SELECT 1 FROM public.tenants t
              WHERE t.id::text = split_part(name, '/', 2)
                AND split_part(name, '/', 1) = coalesce(t.manager_id,t.broker_id)::text
          ))) AS paths_to_review
FROM storage.objects WHERE bucket_id IN ('documents', 'agreements-pdf', 'tenant-documents') GROUP BY bucket_id;
SELECT p.oid::regprocedure AS routine, p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_grant,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_grant
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f'
  AND (p.prosrc ~* 'storage[.]objects|signed.?url|tenant.documents|agreements.pdf'
       OR p.proname IN ('auth_uid_not_banned','is_admin','has_property_share','owns_property'));
