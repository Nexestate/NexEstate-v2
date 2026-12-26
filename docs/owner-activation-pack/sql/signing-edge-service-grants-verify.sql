-- After signing-edge-service-grants-apply.sql. All required flags must be true; links_insert must stay false.
SELECT has_table_privilege('service_role','public.signing_links','SELECT') AS links_read,
       has_table_privilege('service_role','public.signing_links','UPDATE') AS links_update,
       has_table_privilege('service_role','public.signing_links','INSERT') AS links_insert_must_be_false,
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
         AND has_table_privilege('service_role','storage.buckets','SELECT') AS storage_access;