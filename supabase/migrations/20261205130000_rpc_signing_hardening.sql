-- PR-E: Signing RPC hardening (staging first; NOT production until approved).

-- Public read: minimal columns for anonymous signing flow.
CREATE OR REPLACE FUNCTION public.get_signing_link_public_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  token text,
  status signing_status,
  expires_at timestamptz,
  client_name text,
  agreement_type text,
  document_title text,
  show_address_before_signing boolean,
  property_description text,
  property_address text,
  exact_address text,
  hidden_details text,
  commission_percent numeric,
  valid_days integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sl.id,
    sl.token,
    sl.status,
    sl.expires_at,
    sl.client_name,
    sl.agreement_type,
    sl.document_title,
    sl.show_address_before_signing,
    sl.property_description,
    sl.property_address,
    sl.exact_address,
    sl.hidden_details,
    sl.commission_percent,
    sl.valid_days
  FROM public.signing_links sl
  WHERE sl.token = p_token
    AND (sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status <> 'expired';
$$;

GRANT EXECUTE ON FUNCTION public.get_signing_link_public_by_token(text) TO anon, authenticated;

-- Broker signing link: require property access when property_id is set.
CREATE OR REPLACE FUNCTION public.create_broker_signing_link(p_data jsonb)
RETURNS public.signing_links
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.signing_links;
  v_broker_id UUID := auth.uid();
  v_desc TEXT := NULLIF(TRIM(p_data->>'property_description'), '');
  v_addr TEXT := NULLIF(TRIM(COALESCE(p_data->>'exact_address', p_data->>'property_address')), '');
  v_property_id UUID := NULLIF(p_data->>'property_id', '')::UUID;
BEGIN
  IF v_broker_id IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF v_property_id IS NOT NULL THEN
    IF NOT (
      public.is_admin()
      OR public.owns_property(v_property_id)
      OR public.has_property_share(v_property_id, 'edit')
    ) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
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
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_pending_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_pending_invites() TO service_role;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;