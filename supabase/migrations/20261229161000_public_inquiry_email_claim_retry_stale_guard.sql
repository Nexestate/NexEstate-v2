-- Forward-fix: concurrent retry / ownership / provider idempotency for inquiry emails.
-- Does NOT alter 20261229160000. Target: ynpdtbgmbunntckqmcaf (owner apply later).
--
-- Fixes:
-- 1) retry may not reclaim fresh 'sending' (stale >5 minutes only).
-- 2) each successful claim issues claim_token; finalize requires matching token
--    so an old worker cannot finalize a newer worker's claim.
-- 3) provider idempotency_key is stable across stale reclaim of the same in-flight
--    attempt (prevents duplicate Resend delivery after timeout / interrupted finalize);
--    a new key is issued only for a fresh attempt (NULL/pending/failed/skipped).
-- Visitor and admin channels remain independent. Existing inquiry rows are not rewritten.

DROP FUNCTION IF EXISTS public.claim_public_inquiry_email_slot(uuid, text, boolean, int);
DROP FUNCTION IF EXISTS public.finalize_public_inquiry_email_slot(uuid, text, text, jsonb);

CREATE OR REPLACE FUNCTION public.claim_public_inquiry_email_slot(
  p_inquiry_id uuid,
  p_channel text,
  p_retry boolean DEFAULT false,
  p_max_age_minutes int DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  inquiry_type text,
  full_name text,
  email text,
  subject text,
  message text,
  source_path text,
  created_at timestamptz,
  visitor_email_status text,
  admin_email_status text,
  email_delivery jsonb,
  claimed boolean,
  claim_token uuid,
  idempotency_key text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.public_site_inquiries%ROWTYPE;
  v_ok boolean := false;
  v_sending_stale boolean := false;
  v_token uuid := NULL;
  v_idem text := NULL;
  v_delivery jsonb;
  v_claimed_at_key text;
  v_token_key text;
  v_idem_key text;
  v_status text;
BEGIN
  IF p_channel NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
  END IF;

  IF p_channel = 'visitor' THEN
    v_claimed_at_key := 'visitor_claimed_at';
    v_token_key := 'visitor_claim_token';
    v_idem_key := 'visitor_idempotency_key';
  ELSE
    v_claimed_at_key := 'admin_claimed_at';
    v_token_key := 'admin_claim_token';
    v_idem_key := 'admin_idempotency_key';
  END IF;

  SELECT * INTO v_row
  FROM public.public_site_inquiries
  WHERE public.public_site_inquiries.id = p_inquiry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p_max_age_minutes IS NOT NULL
     AND v_row.created_at < (now() - make_interval(mins => greatest(p_max_age_minutes, 1))) THEN
    id := v_row.id;
    inquiry_type := v_row.inquiry_type;
    full_name := v_row.full_name;
    email := v_row.email;
    subject := v_row.subject;
    message := v_row.message;
    source_path := v_row.source_path;
    created_at := v_row.created_at;
    visitor_email_status := v_row.visitor_email_status;
    admin_email_status := v_row.admin_email_status;
    email_delivery := v_row.email_delivery;
    claimed := false;
    claim_token := NULL;
    idempotency_key := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  v_delivery := coalesce(v_row.email_delivery, '{}'::jsonb);
  IF p_channel = 'visitor' THEN
    v_status := v_row.visitor_email_status;
  ELSE
    v_status := v_row.admin_email_status;
  END IF;

  v_sending_stale :=
    v_status = 'sending'
    AND coalesce((v_delivery ->> v_claimed_at_key)::timestamptz, v_row.created_at)
      < now() - interval '5 minutes';

  IF p_retry THEN
    IF v_status IN ('failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending')
       OR v_sending_stale THEN
      v_ok := true;
    END IF;
  ELSE
    IF v_status IS NULL OR v_status = 'pending' OR v_sending_stale THEN
      v_ok := true;
    END IF;
  END IF;

  IF v_ok THEN
    v_token := gen_random_uuid();
    -- Fresh attempt → new provider idempotency key.
    -- Stale reclaim of active sending → keep prior key so Resend dedupes the same attempt.
    IF v_sending_stale AND coalesce(v_delivery ->> v_idem_key, '') <> '' THEN
      v_idem := v_delivery ->> v_idem_key;
    ELSE
      v_idem := 'nexestate-inq-' || p_inquiry_id::text || '-' || p_channel || '-' || v_token::text;
    END IF;

    v_delivery := v_delivery
      || jsonb_build_object(
        v_claimed_at_key, to_jsonb(now()),
        v_token_key, to_jsonb(v_token),
        v_idem_key, to_jsonb(v_idem)
      );

    IF p_channel = 'visitor' THEN
      UPDATE public.public_site_inquiries AS i
      SET visitor_email_status = 'sending',
          email_delivery = v_delivery
      WHERE i.id = p_inquiry_id
      RETURNING i.* INTO v_row;
    ELSE
      UPDATE public.public_site_inquiries AS i
      SET admin_email_status = 'sending',
          email_delivery = v_delivery
      WHERE i.id = p_inquiry_id
      RETURNING i.* INTO v_row;
    END IF;
  END IF;

  id := v_row.id;
  inquiry_type := v_row.inquiry_type;
  full_name := v_row.full_name;
  email := v_row.email;
  subject := v_row.subject;
  message := v_row.message;
  source_path := v_row.source_path;
  created_at := v_row.created_at;
  visitor_email_status := v_row.visitor_email_status;
  admin_email_status := v_row.admin_email_status;
  email_delivery := v_row.email_delivery;
  claimed := v_ok;
  claim_token := CASE WHEN v_ok THEN v_token ELSE NULL END;
  idempotency_key := CASE WHEN v_ok THEN v_idem ELSE NULL END;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_public_inquiry_email_slot(uuid, text, boolean, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_public_inquiry_email_slot(uuid, text, boolean, int)
  TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_public_inquiry_email_slot(
  p_inquiry_id uuid,
  p_channel text,
  p_claim_token uuid,
  p_status text,
  p_delivery_patch jsonb DEFAULT '{}'::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token_key text;
  v_updated int := 0;
BEGIN
  IF p_channel NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
  END IF;
  IF p_claim_token IS NULL THEN
    RAISE EXCEPTION 'missing_claim_token' USING ERRCODE = 'P0001';
  END IF;
  IF p_status NOT IN (
    'sent_to_provider',
    'failed',
    'skipped_no_provider',
    'skipped_no_recipient',
    'duplicate_suppressed'
  ) THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = 'P0001';
  END IF;

  v_token_key := CASE WHEN p_channel = 'visitor' THEN 'visitor_claim_token' ELSE 'admin_claim_token' END;

  IF p_channel = 'visitor' THEN
    UPDATE public.public_site_inquiries AS i
    SET visitor_email_status = p_status,
        email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
          || coalesce(p_delivery_patch, '{}'::jsonb)
          || jsonb_build_object('updated_at', to_jsonb(now()))
    WHERE i.id = p_inquiry_id
      AND i.visitor_email_status = 'sending'
      AND (i.email_delivery ->> v_token_key) = p_claim_token::text;
  ELSE
    UPDATE public.public_site_inquiries AS i
    SET admin_email_status = p_status,
        email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
          || coalesce(p_delivery_patch, '{}'::jsonb)
          || jsonb_build_object('updated_at', to_jsonb(now()))
    WHERE i.id = p_inquiry_id
      AND i.admin_email_status = 'sending'
      AND (i.email_delivery ->> v_token_key) = p_claim_token::text;
  END IF;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_public_inquiry_email_slot(uuid, text, uuid, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_public_inquiry_email_slot(uuid, text, uuid, text, jsonb)
  TO service_role;
