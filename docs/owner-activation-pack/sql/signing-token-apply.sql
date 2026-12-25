-- HELD. Separate approval. Only replace the reviewed bodies, preserving grants and function settings.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
DECLARE
  target regprocedure;
  definition text;
  body text;
BEGIN
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace
      AND proname IN ('get_signing_link_public_by_token','complete_signing_by_token')) <> 2
  THEN RAISE EXCEPTION 'Unexpected signing RPC overloads'; END IF;
  FOR i IN 1..2 LOOP
    target := (ARRAY['public.get_signing_link_public_by_token(text)','public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'])[i]::regprocedure;
    SELECT pg_get_functiondef(oid), prosrc INTO STRICT definition, body FROM pg_proc
      WHERE oid=target AND prosecdef AND proconfig=ARRAY['search_path=public'];
    IF btrim(replace(body,chr(13),''),chr(10)||' ') <> (ARRAY[
      $lookup$SELECT
    sl.id,
    sl.token,
    sl.status,
    sl.expires_at,
    sl.client_name,
    sl.agreement_type,
    sl.show_address_before_signing,
    sl.property_description,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.property_address
      ELSE NULL
    END,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.exact_address
      ELSE NULL
    END,
    sl.commission_percent,
    sl.valid_days,
    sl.signed_at
  FROM public.signing_links sl
  WHERE sl.token = p_token
    AND (sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status <> 'expired';$lookup$,
      $complete$DECLARE
  v_updated INT;
BEGIN
  UPDATE signing_links
  SET
    status = 'signed',
    signed_at = NOW(),
    client_name = p_client_name,
    client_phone = p_client_phone,
    client_email = p_client_email,
    signature_data = p_signature_data,
    signer_id_number = COALESCE(p_signer_id_number, signer_id_number),
    signer_company_name = COALESCE(p_signer_company_name, signer_company_name),
    signer_address = COALESCE(p_signer_address, signer_address)
  WHERE token = p_token
    AND status IN ('pending', 'sent')
    AND (expires_at IS NULL OR expires_at > NOW());

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;$complete$])[i]
    THEN RAISE EXCEPTION 'Signing RPC changed: %',target; END IF;
    EXECUTE replace(definition,body,(ARRAY[
      $lookup$SELECT
    sl.id,
    sl.token,
    sl.status,
    sl.expires_at,
    sl.client_name,
    sl.agreement_type,
    sl.show_address_before_signing,
    sl.property_description,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.property_address
      ELSE NULL
    END,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.exact_address
      ELSE NULL
    END,
    sl.commission_percent,
    sl.valid_days,
    sl.signed_at
  FROM public.signing_links sl
  WHERE sl.token = p_token
    AND (sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status NOT IN ('expired','cancelled')
    AND sl.token NOT LIKE 'draft-%';$lookup$,
      $complete$DECLARE
  v_updated INT;
BEGIN
  UPDATE signing_links
  SET
    status = 'signed',
    signed_at = NOW(),
    client_name = p_client_name,
    client_phone = p_client_phone,
    client_email = p_client_email,
    signature_data = p_signature_data,
    signer_id_number = COALESCE(p_signer_id_number, signer_id_number),
    signer_company_name = COALESCE(p_signer_company_name, signer_company_name),
    signer_address = COALESCE(p_signer_address, signer_address)
  WHERE token = p_token
    AND token NOT LIKE 'draft-%'
    AND signed_at IS NULL
    AND status IN ('pending', 'sent')
    AND (expires_at IS NULL OR expires_at > NOW());

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;$complete$])[i]);
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=target AND prosrc=(ARRAY[
      $lookup$SELECT
    sl.id,
    sl.token,
    sl.status,
    sl.expires_at,
    sl.client_name,
    sl.agreement_type,
    sl.show_address_before_signing,
    sl.property_description,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.property_address
      ELSE NULL
    END,
    CASE
      WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.exact_address
      ELSE NULL
    END,
    sl.commission_percent,
    sl.valid_days,
    sl.signed_at
  FROM public.signing_links sl
  WHERE sl.token = p_token
    AND (sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status NOT IN ('expired','cancelled')
    AND sl.token NOT LIKE 'draft-%';$lookup$,
      $complete$DECLARE
  v_updated INT;
BEGIN
  UPDATE signing_links
  SET
    status = 'signed',
    signed_at = NOW(),
    client_name = p_client_name,
    client_phone = p_client_phone,
    client_email = p_client_email,
    signature_data = p_signature_data,
    signer_id_number = COALESCE(p_signer_id_number, signer_id_number),
    signer_company_name = COALESCE(p_signer_company_name, signer_company_name),
    signer_address = COALESCE(p_signer_address, signer_address)
  WHERE token = p_token
    AND token NOT LIKE 'draft-%'
    AND signed_at IS NULL
    AND status IN ('pending', 'sent')
    AND (expires_at IS NULL OR expires_at > NOW());

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;$complete$])[i])
    THEN RAISE EXCEPTION 'Signing RPC verification failed: %',target; END IF;
  END LOOP;
END $guard$;
COMMIT;
SELECT (SELECT count(*)=2 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND has_function_privilege('anon',oid,'EXECUTE')) AS token_guards_ok;
