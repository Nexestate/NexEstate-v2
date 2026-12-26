-- READ ONLY. Target ynpdtbgmbunntckqmcaf. No tokens, filenames or identity values.
BEGIN READ ONLY;
-- Test actual anon context without using real accounts.
SET LOCAL ROLE anon;
DO $anon$
BEGIN
  -- No user session. Reject NULL, true and execution failures.
  PERFORM set_config('request.jwt.claims','{}',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  IF auth.uid() IS NOT NULL OR public.is_admin() IS DISTINCT FROM false
     OR public.auth_uid_not_banned() IS DISTINCT FROM false
     OR public.owns_property('00000000-0000-0000-0000-000000000000') IS DISTINCT FROM false
     OR public.has_property_share('00000000-0000-0000-0000-000000000000','view') IS DISTINCT FROM false
  THEN RAISE EXCEPTION 'Authorization helper is not fail-closed with empty claims'; END IF;
END $anon$;
RESET ROLE;
-- One result grid for the SQL editor. Keep definitions and rollback statements private.
SELECT 'anonymous_helpers_denied' AS check_name, true AS ok,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT (SELECT count(*) FROM public.leases) AS leases, (SELECT count(*) FROM public.tenants) AS tenants,
           (SELECT count(*) FROM public.property_units) AS units,
           (SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton) AS writes_enabled
  ) r) AS business_state,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT requested.id, b.id IS NOT NULL AS present, b.public, b.file_size_limit, b.allowed_mime_types,
           (SELECT count(*) FROM storage.objects o WHERE o.bucket_id=requested.id) AS objects
    FROM (VALUES ('documents'),('agreements-pdf'),('tenant-documents'),('signed-contracts')) requested(id)
    LEFT JOIN storage.buckets b ON b.id=requested.id
  ) r) AS buckets,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT count(*) FILTER (WHERE signed_at IS NOT NULL) AS signed,
           count(*) FILTER (WHERE signed_at IS NOT NULL AND pdf_url IS NULL) AS signed_without_pdf,
           count(*) FILTER (WHERE signed_at IS NULL AND pdf_url IS NOT NULL) AS unsigned_with_pdf,
           count(*) FILTER (WHERE pdf_url IS NOT NULL AND pdf_url NOT LIKE '%/signed-contracts/%') AS other_pdf_refs
    FROM public.signing_links
  ) r) AS signing_state,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies WHERE (schemaname,tablename) IN (('storage','objects'),('public','signing_links'),
      ('public','property_shares'),('public','pending_invites'),('public','tenants'),('public','properties'))
    ORDER BY schemaname,tablename,policyname
  ) r) AS policies,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT tgrelid::regclass AS relation, tgname, tgenabled, tgfoid::regprocedure AS handler
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('auth.users'::regclass,'public.profiles'::regclass,
      'public.properties'::regclass,'public.signing_links'::regclass)
  ) r) AS triggers,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT p.oid::regprocedure AS routine, p.prosecdef AS security_definer, p.proconfig, p.proacl,
           has_function_privilege('anon',p.oid,'EXECUTE') AS anon_grant,
           has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_grant,
           pg_get_functiondef(p.oid) AS definition
    FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind='f'
    AND (p.proname IN ('auth_uid_not_banned','admin_is_user_banned','is_admin','has_property_share','owns_property',
        'handle_new_user','claim_pending_invites','claim_invites_for_user','claim_my_pending_invites',
        'on_auth_user_email_confirmed','user_can_share_property','can_share_property','get_shared_tenant_card','create_broker_signing_link','properties_guard_ownership')
        OR p.proname LIKE '%signing%token%' OR p.prosrc ~* 'storage[.]objects|signed.?url|tenant.documents|agreements.pdf|signed.contracts|pdf_url')
    ORDER BY p.proname
  ) r) AS routines,
  (SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM (
    SELECT format('GRANT EXECUTE ON FUNCTION %s TO %s%s;',p.oid::regprocedure,
           CASE WHEN acl.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(acl.grantee)) END,
           CASE WHEN acl.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END) AS legacy_rpc_rollback
    FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
    WHERE p.oid=to_regprocedure('public.get_signing_link_by_token(text)')
      AND acl.privilege_type='EXECUTE' AND (acl.grantee=0 OR pg_get_userbyid(acl.grantee) IN ('anon','authenticated'))
  ) r) AS legacy_rpc_rollback;
COMMIT;
