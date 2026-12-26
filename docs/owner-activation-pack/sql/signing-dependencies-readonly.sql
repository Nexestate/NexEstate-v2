-- Single read-only result. No tokens, personal records or function bodies.
WITH relations AS (
  SELECT oid, oid::regclass::text AS name, relrowsecurity, relforcerowsecurity
  FROM pg_class WHERE oid IN ('public.signing_links'::regclass,'storage.objects'::regclass,'storage.buckets'::regclass)
), routines AS (
  SELECT p.oid::regprocedure::text AS signature, pg_get_function_result(p.oid) AS result,
    p.prosecdef, p.proconfig, p.proacl, pg_get_userbyid(p.proowner) AS owner,
    has_function_privilege('anon',p.oid,'EXECUTE') AS anon_exec,
    has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_exec,
    has_function_privilege('service_role',p.oid,'EXECUTE') AS service_exec
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='public' AND p.proname IN ('get_signing_link_by_token','get_signing_link_public_by_token',
    'complete_signing_by_token','create_broker_signing_link','require_active_user','auth_uid_not_banned',
    'is_admin','owns_property','has_property_share'))
    OR (n.nspname='auth' AND p.proname IN ('uid','jwt'))
    OR (n.nspname='extensions' AND p.proname='gen_random_bytes')
)
SELECT jsonb_build_object(
  'enum', enum_range(NULL::public.signing_status),
  'relations', (SELECT jsonb_agg(r) FROM relations r),
  'columns', (SELECT jsonb_agg(jsonb_build_object('table',r.name,'name',a.attname,
    'type',format_type(a.atttypid,a.atttypmod),'required',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid))
    ORDER BY r.name,a.attnum) FROM relations r JOIN pg_attribute a ON a.attrelid=r.oid
    LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attnum>0 AND NOT a.attisdropped),
  'constraints', (SELECT jsonb_agg(pg_get_constraintdef(oid)) FROM pg_constraint WHERE conrelid='public.signing_links'::regclass),
  'triggers', (SELECT jsonb_agg(pg_get_triggerdef(oid)) FROM pg_trigger WHERE tgrelid='public.signing_links'::regclass AND NOT tgisinternal),
  'roles', (SELECT jsonb_agg(jsonb_build_object('name',rolname,'bypass',rolbypassrls,'super',rolsuper,
    'extensions_usage',has_schema_privilege(rolname,'extensions','USAGE'),
    'signing_links_select',has_table_privilege(rolname,'public.signing_links','SELECT'),
    'signing_links_update',has_table_privilege(rolname,'public.signing_links','UPDATE'),
    'signing_links_insert',has_table_privilege(rolname,'public.signing_links','INSERT')))
    FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')),
  'routines', (SELECT jsonb_agg(q) FROM routines q),
  'policies', (SELECT jsonb_agg(p) FROM pg_policies p WHERE (schemaname,tablename) IN
    (('public','signing_links'),('storage','objects'))),
  'bucket_count', (SELECT count(*) FROM storage.buckets WHERE id='signed-contracts'),
  'object_count', (SELECT count(*) FROM storage.objects WHERE bucket_id='signed-contracts'),
  'counts', (SELECT jsonb_build_object('signed',count(*) FILTER (WHERE signed_at IS NOT NULL),
    'signed_without_pdf',count(*) FILTER (WHERE status='signed' AND signed_at IS NOT NULL AND pdf_url IS NULL),
    'unsigned_with_pdf',count(*) FILTER (WHERE signed_at IS NULL AND pdf_url IS NOT NULL)) FROM public.signing_links)
) AS signing_dependencies;
