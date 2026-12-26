-- Read-only. Run before signing-edge-service-grants-apply.sql (after signing-security-apply.sql).
-- Matches production 2026-12-26: links and column lookups false; storage_access true; column_acl null.
SELECT has_schema_privilege('service_role','public','USAGE') AS public_usage,
       EXISTS (SELECT FROM pg_extension WHERE extname='pgcrypto' AND extnamespace='extensions'::regnamespace)
         AND to_regprocedure('extensions.gen_random_bytes(integer)') IS NOT NULL AS pgcrypto_ready,
       EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='signing_links'
         AND policyname='nex_signed_update' AND permissive='RESTRICTIVE') AS signing_guard_active,
       has_table_privilege('service_role','public.signing_links','SELECT') AS links_read,
       has_table_privilege('service_role','public.signing_links','UPDATE') AS links_update,
       has_table_privilege('service_role','public.signing_links','INSERT') AS links_insert,
       has_column_privilege('service_role','public.properties','id','SELECT') AS properties_id,
       has_column_privilege('service_role','public.properties','title','SELECT') AS properties_title,
       has_column_privilege('service_role','public.properties','address','SELECT') AS properties_address,
       has_column_privilege('service_role','public.profiles','id','SELECT') AS profiles_id,
       has_column_privilege('service_role','public.profiles','email','SELECT') AS profiles_email,
       has_column_privilege('service_role','public.profiles','full_name','SELECT') AS profiles_full_name,
       has_column_privilege('service_role','public.profiles','role','SELECT') AS profiles_role,
       has_schema_privilege('service_role','storage','USAGE')
         AND has_table_privilege('service_role','storage.objects','SELECT')
         AND has_table_privilege('service_role','storage.objects','INSERT')
         AND has_table_privilege('service_role','storage.buckets','SELECT') AS storage_access,
       (SELECT count(*) FROM pg_attribute WHERE attrelid='public.signing_links'::regclass AND attacl IS NOT NULL) AS signing_links_column_grants;