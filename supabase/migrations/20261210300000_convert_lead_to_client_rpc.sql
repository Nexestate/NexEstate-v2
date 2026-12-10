-- Atomic lead → client conversion (row lock + single transaction).
CREATE OR REPLACE FUNCTION public.convert_lead_to_client(
  p_lead_id uuid,
  p_mode text,
  p_client_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_broker uuid;
  v_lead public.leads%ROWTYPE;
  v_client_id uuid;
  v_created boolean := false;
  v_updated int;
BEGIN
  v_broker := auth.uid();
  IF v_broker IS NULL THEN
    RAISE EXCEPTION 'נדרשת התחברות' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id AND broker_id = v_broker
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ליד לא נמצא' USING ERRCODE = 'P0002';
  END IF;

  IF v_lead.converted_client_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'client_id', v_lead.converted_client_id,
      'created', false,
      'already_converted', true
    );
  END IF;

  IF p_mode = 'link' THEN
    IF p_client_id IS NULL THEN
      RAISE EXCEPTION 'חסר מזהה לקוח';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.clients c WHERE c.id = p_client_id AND c.broker_id = v_broker
    ) THEN
      RAISE EXCEPTION 'לקוח לא נמצא או שאין הרשאה';
    END IF;
    v_client_id := p_client_id;
  ELSIF p_mode = 'new' THEN
    INSERT INTO public.clients (
      broker_id,
      full_name,
      type,
      phone,
      email,
      source,
      notes,
      linked_property_id
    )
    VALUES (
      v_broker,
      v_lead.full_name,
      'buyer',
      NULLIF(trim(v_lead.phone), ''),
      v_lead.email,
      COALESCE(v_lead.source, 'המרה מליד'),
      v_lead.notes,
      v_lead.property_id
    )
    RETURNING id INTO v_client_id;
    v_created := true;
  ELSE
    RAISE EXCEPTION 'מצב המרה לא חוקי';
  END IF;

  UPDATE public.leads
  SET
    converted_client_id = v_client_id,
    status = 'won',
    updated_at = now()
  WHERE id = p_lead_id
    AND broker_id = v_broker
    AND converted_client_id IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 0 THEN
    SELECT converted_client_id INTO v_client_id
    FROM public.leads
    WHERE id = p_lead_id AND broker_id = v_broker;

    RETURN jsonb_build_object(
      'client_id', v_client_id,
      'created', false,
      'already_converted', true
    );
  END IF;

  RETURN jsonb_build_object(
    'client_id', v_client_id,
    'created', v_created,
    'already_converted', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.convert_lead_to_client(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client(uuid, text, uuid) TO authenticated;

COMMENT ON FUNCTION public.convert_lead_to_client IS
  'Locks lead row; creates or links client; idempotent when already converted.';