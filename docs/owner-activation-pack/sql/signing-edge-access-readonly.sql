-- Effective privileges for the Edge paths. A role with BYPASSRLS still needs table privileges.
SELECT has_schema_privilege('service_role','public','USAGE') AS public_usage,
       EXISTS (SELECT FROM pg_extension WHERE extname='pgcrypto' AND extnamespace='extensions'::regnamespace)
         AND to_regprocedure('extensions.gen_random_bytes(integer)') IS NOT NULL AS pgcrypto_ready,
       has_table_privilege('service_role','public.signing_links','SELECT') AS links_read,
       has_table_privilege('service_role','public.signing_links','UPDATE') AS links_update,
       has_table_privilege('service_role','public.signing_links','INSERT') AS links_insert_unused,
       has_column_privilege('service_role','public.properties','title','SELECT')
         AND has_column_privilege('service_role','public.properties','address','SELECT')
         AND has_column_privilege('service_role','public.properties','id','SELECT') AS property_lookup,
       has_column_privilege('service_role','public.profiles','email','SELECT')
         AND has_column_privilege('service_role','public.profiles','full_name','SELECT')
         AND has_column_privilege('service_role','public.profiles','role','SELECT')
         AND has_column_privilege('service_role','public.profiles','id','SELECT') AS profile_lookup,
       has_schema_privilege('service_role','storage','USAGE')
         AND has_table_privilege('service_role','storage.objects','SELECT')
         AND has_table_privilege('service_role','storage.objects','INSERT')
         AND has_table_privilege('service_role','storage.buckets','SELECT') AS storage_access,
       (SELECT relacl FROM pg_class WHERE oid='public.signing_links'::regclass) AS links_acl,
       (SELECT jsonb_agg(jsonb_build_object('column',attname,'acl',attacl))
          FROM pg_attribute WHERE attrelid='public.signing_links'::regclass AND attacl IS NOT NULL) AS column_acl;
