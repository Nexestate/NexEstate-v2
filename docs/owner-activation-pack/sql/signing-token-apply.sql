-- HELD. Reviewed production bodies only. Preserve signatures, defaults, permissions and search paths.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
DECLARE
  targets regprocedure[] := ARRAY['public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure];
  original text[] := ARRAY[$body0$SELECT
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
    AND sl.status <> 'expired';$body0$,
    $body1$DECLARE v_updated INT;
BEGIN
  UPDATE signing_links SET
    status = 'signed', signed_at = NOW(),
    client_name = p_client_name, client_phone = p_client_phone, client_email = p_client_email,
    signature_data = p_signature_data,
    signer_id_number = COALESCE(p_signer_id_number, signer_id_number),
    signer_company_name = COALESCE(p_signer_company_name, signer_company_name),
    signer_address = COALESCE(p_signer_address, signer_address)
  WHERE token = p_token AND status IN ('pending', 'sent')
    AND (expires_at IS NULL OR expires_at > NOW());
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;$body1$,
    $body2$DECLARE
  v_row public.signing_links;
  v_broker_id UUID := auth.uid();
  v_desc TEXT := NULLIF(TRIM(p_data->>'property_description'), '');
  v_addr TEXT := NULLIF(TRIM(COALESCE(p_data->>'exact_address', p_data->>'property_address')), '');
  v_property_id UUID := NULLIF(p_data->>'property_id', '')::UUID;
BEGIN PERFORM public.require_active_user();
  IF v_broker_id IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF v_property_id IS NULL AND (v_desc IS NULL OR v_addr IS NULL) THEN
    RAISE EXCEPTION 'יש לציין נכס: בחר נכס קיים או מלא תיאור נכס וכתובת מדויקת';
  END IF;

  INSERT INTO public.signing_links (
    broker_id,
    token,
    client_name,
    client_phone,
    client_email,
    recipient_email,
    document_title,
    agreement_type,
    commission_percent,
    valid_days,
    expires_at,
    property_id,
    deal_type,
    property_description,
    property_address,
    exact_address,
    show_address_before_signing,
    price,
    hidden_details,
    commission_type,
    minimum_commission,
    payment_days,
    broker_name,
    status
  ) VALUES (
    v_broker_id,
    COALESCE(NULLIF(p_data->>'token', ''), encode(gen_random_bytes(16), 'hex')),
    p_data->>'client_name',
    COALESCE(p_data->>'client_phone', ''),
    p_data->>'client_email',
    COALESCE(p_data->>'recipient_email', p_data->>'client_email'),
    p_data->>'document_title',
    COALESCE(p_data->>'agreement_type', 'exclusive'),
    COALESCE((p_data->>'commission_percent')::NUMERIC, 2),
    COALESCE((p_data->>'valid_days')::INT, 30),
    COALESCE((p_data->>'expires_at')::TIMESTAMPTZ, NOW() + make_interval(days => COALESCE((p_data->>'valid_days')::INT, 30))),
    v_property_id,
    COALESCE(p_data->>'deal_type', 'sale'),
    v_desc,
    v_addr,
    v_addr,
    COALESCE((p_data->>'show_address_before_signing')::BOOLEAN, false),
    NULLIF(p_data->>'price', '')::NUMERIC,
    NULLIF(p_data->>'hidden_details', ''),
    COALESCE(p_data->>'commission_type', 'percentage'),
    NULLIF(p_data->>'minimum_commission', '')::NUMERIC,
    COALESCE((p_data->>'payment_days')::INT, 3),
    p_data->>'broker_name',
    COALESCE(p_data->>'status', 'pending')::signing_status
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;$body2$];
  replacement text[] := ARRAY[$body0$SELECT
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
    AND (sl.status = 'signed' OR sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status IN ('pending','sent','opened','signed')
    AND sl.token NOT LIKE 'draft-%';$body0$,
    $body1$DECLARE v_updated INT;
BEGIN
  UPDATE signing_links SET
    status = 'signed', signed_at = NOW(),
    client_name = p_client_name, client_phone = p_client_phone, client_email = p_client_email,
    signature_data = p_signature_data,
    signer_id_number = COALESCE(p_signer_id_number, signer_id_number),
    signer_company_name = COALESCE(p_signer_company_name, signer_company_name),
    signer_address = COALESCE(p_signer_address, signer_address)
  WHERE token = p_token AND status IN ('pending', 'sent', 'opened')
    AND token NOT LIKE 'draft-%' AND signed_at IS NULL
    AND (expires_at IS NULL OR expires_at > NOW());
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;$body1$,
    $body2$DECLARE
  v_row public.signing_links;
  v_broker_id UUID := auth.uid();
  v_desc TEXT := NULLIF(TRIM(p_data->>'property_description'), '');
  v_addr TEXT := NULLIF(TRIM(COALESCE(p_data->>'exact_address', p_data->>'property_address')), '');
  v_property_id UUID := NULLIF(p_data->>'property_id', '')::UUID;
BEGIN PERFORM public.require_active_user();
  IF auth.jwt()->>'is_anonymous' = 'true' OR COALESCE(p_data->>'status','pending') NOT IN ('pending','sent')
     OR COALESCE(p_data->>'token','') LIKE 'draft-%' THEN
    RAISE EXCEPTION 'Invalid signing link creation';
  END IF;
  IF v_broker_id IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF v_property_id IS NULL AND (v_desc IS NULL OR v_addr IS NULL) THEN
    RAISE EXCEPTION 'יש לציין נכס: בחר נכס קיים או מלא תיאור נכס וכתובת מדויקת';
  END IF;

  INSERT INTO public.signing_links (
    broker_id,
    token,
    client_name,
    client_phone,
    client_email,
    recipient_email,
    document_title,
    agreement_type,
    commission_percent,
    valid_days,
    expires_at,
    property_id,
    deal_type,
    property_description,
    property_address,
    exact_address,
    show_address_before_signing,
    price,
    hidden_details,
    commission_type,
    minimum_commission,
    payment_days,
    broker_name,
    status
  ) VALUES (
    v_broker_id,
    COALESCE(NULLIF(p_data->>'token', ''), encode(extensions.gen_random_bytes(16), 'hex')),
    p_data->>'client_name',
    COALESCE(p_data->>'client_phone', ''),
    p_data->>'client_email',
    COALESCE(p_data->>'recipient_email', p_data->>'client_email'),
    p_data->>'document_title',
    COALESCE(p_data->>'agreement_type', 'exclusive'),
    COALESCE((p_data->>'commission_percent')::NUMERIC, 2),
    COALESCE((p_data->>'valid_days')::INT, 30),
    COALESCE((p_data->>'expires_at')::TIMESTAMPTZ, NOW() + make_interval(days => COALESCE((p_data->>'valid_days')::INT, 30))),
    v_property_id,
    COALESCE(p_data->>'deal_type', 'sale'),
    v_desc,
    v_addr,
    v_addr,
    COALESCE((p_data->>'show_address_before_signing')::BOOLEAN, false),
    NULLIF(p_data->>'price', '')::NUMERIC,
    NULLIF(p_data->>'hidden_details', ''),
    COALESCE(p_data->>'commission_type', 'percentage'),
    NULLIF(p_data->>'minimum_commission', '')::NUMERIC,
    COALESCE((p_data->>'payment_days')::INT, 3),
    p_data->>'broker_name',
    COALESCE(p_data->>'status', 'pending')::signing_status
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;$body2$];
  source text;
  definition text;
BEGIN
  IF to_regprocedure('public.require_active_user()') IS NULL OR to_regprocedure('auth.uid()') IS NULL
     OR to_regprocedure('auth.jwt()') IS NULL THEN
    RAISE EXCEPTION 'Missing require_active_user(), auth.uid() or auth.jwt()';
  END IF;
  IF EXISTS (
    SELECT FROM (VALUES ('status','public.signing_status'),('token','text'),('broker_id','uuid'),
      ('signed_at','timestamptz'),('expires_at','timestamptz'),('signature_data','jsonb'),
      ('pdf_url','text'),('id','uuid')) AS expected(col,typ)
    WHERE NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.signing_links'::regclass
      AND attname=expected.col AND atttypid=expected.typ::regtype AND NOT attisdropped)
  ) THEN RAISE EXCEPTION 'Unexpected signing_links column or type. Check signing-dependencies-readonly.sql'; END IF;
  IF enum_range(NULL::public.signing_status)::text[] IS DISTINCT FROM
     ARRAY['pending','sent','opened','signed','declined','expired','revoked'] THEN
    RAISE EXCEPTION 'public.signing_status differs from reviewed production';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname='pgcrypto' AND extnamespace='extensions'::regnamespace)
     OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL
  THEN RAISE EXCEPTION 'Expected pgcrypto in extensions schema'; END IF;
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace
      AND proname IN ('get_signing_link_public_by_token','complete_signing_by_token','create_broker_signing_link')) <> 3
  THEN RAISE EXCEPTION 'Expected exactly three signing RPC signatures without overloads'; END IF;
  IF NOT EXISTS (SELECT FROM pg_proc p, aclexplode(p.proacl) a
    WHERE p.oid='public.create_broker_signing_link(jsonb)'::regprocedure AND a.grantee='authenticated'::regrole AND a.privilege_type='EXECUTE')
  THEN RAISE EXCEPTION 'Missing direct authenticated create grant'; END IF;
  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid='public.create_broker_signing_link(jsonb)'::regprocedure AND prorettype='public.signing_links'::regtype)
    OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=targets[2] AND prorettype='boolean'::regtype)
    OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=targets[1] AND proretset AND prorettype='record'::regtype)
  THEN RAISE EXCEPTION 'Unexpected signing RPC return type'; END IF;
  FOR i IN 1..3 LOOP
    SELECT pg_get_functiondef(oid), prosrc INTO STRICT definition, source FROM pg_proc WHERE oid=targets[i];
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid=targets[i]) THEN RAISE EXCEPTION '% missing SECURITY DEFINER',targets[i]; END IF;
    IF (SELECT proconfig FROM pg_proc WHERE oid=targets[i]) IS DISTINCT FROM ARRAY['search_path=public'] THEN RAISE EXCEPTION '% search path mismatch',targets[i]; END IF;
    IF NOT has_function_privilege('authenticated',targets[i],'EXECUTE') THEN RAISE EXCEPTION '% missing authenticated EXECUTE',targets[i]; END IF;
    IF i<>3 AND NOT has_function_privilege('anon',targets[i],'EXECUTE') THEN RAISE EXCEPTION '% missing anon EXECUTE',targets[i]; END IF;
    IF btrim(replace(source,chr(13),''),E' \t\n') IS DISTINCT FROM btrim(replace(original[i],chr(13),''),E' \t\n')
    THEN RAISE EXCEPTION 'Signing RPC changed: %',targets[i]; END IF;
    EXECUTE replace(definition,source,replacement[i]);
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=targets[i] AND prosrc=replacement[i])
    THEN RAISE EXCEPTION 'Signing RPC verification failed: %',targets[i]; END IF;
  END LOOP;
  REVOKE EXECUTE ON FUNCTION public.create_broker_signing_link(jsonb) FROM PUBLIC, anon;
  IF has_function_privilege('anon','public.create_broker_signing_link(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous create_broker_signing_link access remains';
  END IF;
END $guard$;
COMMIT;

SELECT (SELECT count(*)=3 FROM pg_proc WHERE oid IN ('public.get_signing_link_public_by_token(text)'::regprocedure,'public.complete_signing_by_token(text,text,text,text,jsonb,text,text,text)'::regprocedure,'public.create_broker_signing_link(jsonb)'::regprocedure)
   AND prosrc LIKE '%draft-%' AND prosecdef
   AND (proname='create_broker_signing_link' OR prosrc LIKE '%opened%')
   AND (proname <> 'get_signing_link_public_by_token' OR
        position('sl.status IN (''pending'',''sent'',''opened'',''signed'')' in prosrc)>0)
   AND (proname <> 'complete_signing_by_token' OR
        position('status IN (''pending'', ''sent'', ''opened'')' in prosrc)>0
        AND prosrc LIKE '%signed_at IS NULL%' AND prosrc LIKE '%expires_at > NOW()%')
   AND prosrc NOT LIKE '%cancelled%'
   AND has_function_privilege('authenticated',oid,'EXECUTE')
   AND (CASE WHEN proname='create_broker_signing_link' THEN prosrc LIKE '%extensions.gen_random_bytes(16)%' AND NOT has_function_privilege('anon',oid,'EXECUTE') ELSE has_function_privilege('anon',oid,'EXECUTE') END)) AS token_guards_ok;
