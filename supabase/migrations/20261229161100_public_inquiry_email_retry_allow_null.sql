-- Sprint A: allow admin retry to reclaim channels still at NULL status.
-- Does NOT alter applied 60000/61000 files. Target: ynpdtbgmbunntckqmcaf (owner apply later).
--
-- Root cause: 61000 retry eligibility omitted NULL (only failed/skipped/pending/stale-sending).
-- Failed pre-fix inquiries stayed NULL → Edge retry returned HTTP 200 no-op (inapp only).
--
-- Also: after Resend Idempotency-Key window (24h), reclaiming a stale "sending" attempt
-- without provider_id must NOT mint a new key or re-send (delivery uncertain).
-- Uses email_delivery jsonb only — no table schema / CHECK / RLS / grant expansion.
--
-- Preserves: FOR UPDATE concurrency, claim_token ownership, finalize token match,
-- stale sending (>5m) reclaim with stable Idempotency-Key within 24h.
-- Does not rewrite existing inquiry rows. Grants unchanged (service_role only).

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
  v_idem_created_key text;
  v_uncertain_key text;
  v_uncertain_at_key text;
  v_uncertain_reason_key text;
  v_status text;
  v_prior_provider text := NULL;
  v_idem_created_at timestamptz := NULL;
  v_idem_age_hours numeric := NULL;
  v_uncertain boolean := false;
BEGIN
  IF p_channel NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
  END IF;

  IF p_channel = 'visitor' THEN
    v_claimed_at_key := 'visitor_claimed_at';
    v_token_key := 'visitor_claim_token';
    v_idem_key := 'visitor_idempotency_key';
    v_idem_created_key := 'visitor_idempotency_created_at';
    v_uncertain_key := 'visitor_delivery_uncertain';
    v_uncertain_at_key := 'visitor_delivery_uncertain_at';
    v_uncertain_reason_key := 'visitor_delivery_uncertain_reason';
  ELSE
    v_claimed_at_key := 'admin_claimed_at';
    v_token_key := 'admin_claim_token';
    v_idem_key := 'admin_idempotency_key';
    v_idem_created_key := 'admin_idempotency_created_at';
    v_uncertain_key := 'admin_delivery_uncertain';
    v_uncertain_at_key := 'admin_delivery_uncertain_at';
    v_uncertain_reason_key := 'admin_delivery_uncertain_reason';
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

  -- Prior provider acceptance recorded in email_delivery → safe to reclaim for recover-only finalize.
  IF v_delivery ? p_channel
     AND jsonb_typeof(v_delivery -> p_channel) = 'object'
     AND coalesce(v_delivery -> p_channel ->> 'provider_id', '') <> '' THEN
    v_prior_provider := v_delivery -> p_channel ->> 'provider_id';
  END IF;

  IF p_retry THEN
    -- Include NULL: pre-fix / never-attempted channels must be retryable.
    -- sent_to_provider is intentionally excluded (no duplicate provider send).
    -- Fresh 'sending' is excluded unless stale (concurrent worker / in-flight).
    IF v_status IS NULL
       OR v_status IN ('failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending')
       OR v_sending_stale THEN
      v_ok := true;
    END IF;
  ELSE
    IF v_status IS NULL OR v_status = 'pending' OR v_sending_stale THEN
      v_ok := true;
    END IF;
  END IF;

  -- Stale "sending" without provider_id: only reclaim while Resend still holds the key (24h).
  -- Otherwise mark delivery uncertain and refuse claim — do not mint a new Idempotency-Key.
  IF v_ok AND v_sending_stale AND v_prior_provider IS NULL THEN
    IF coalesce(v_delivery ->> v_idem_key, '') <> '' THEN
      v_idem_created_at := coalesce(
        (v_delivery ->> v_idem_created_key)::timestamptz,
        (v_delivery ->> v_claimed_at_key)::timestamptz,
        v_row.created_at
      );
      v_idem_age_hours := extract(epoch FROM (now() - v_idem_created_at)) / 3600.0;
      IF v_idem_age_hours > 24 THEN
        v_uncertain := true;
        v_ok := false;
      END IF;
    ELSE
      -- Stale sending with no key and no provider_id — cannot safely invent a new attempt key.
      v_uncertain := true;
      v_ok := false;
    END IF;
  END IF;

  IF v_uncertain THEN
    v_delivery := v_delivery
      || jsonb_build_object(
        v_uncertain_key, to_jsonb(true),
        v_uncertain_at_key, to_jsonb(now()),
        v_uncertain_reason_key, to_jsonb('idempotency_window_expired_or_missing'::text)
      );
    UPDATE public.public_site_inquiries AS i
    SET email_delivery = v_delivery
    WHERE i.id = p_inquiry_id
    RETURNING i.* INTO v_row;
  ELSIF v_ok THEN
    v_token := gen_random_uuid();
    -- Fresh attempt → new provider idempotency key + creation timestamp.
    -- Stale reclaim of active sending → keep prior key + prior created_at so Resend dedupes.
    IF v_sending_stale AND coalesce(v_delivery ->> v_idem_key, '') <> '' THEN
      v_idem := v_delivery ->> v_idem_key;
      v_idem_created_at := coalesce(
        (v_delivery ->> v_idem_created_key)::timestamptz,
        (v_delivery ->> v_claimed_at_key)::timestamptz,
        now()
      );
    ELSE
      v_idem := 'nexestate-inq-' || p_inquiry_id::text || '-' || p_channel || '-' || v_token::text;
      v_idem_created_at := now();
    END IF;

    v_delivery := v_delivery
      || jsonb_build_object(
        v_claimed_at_key, to_jsonb(now()),
        v_token_key, to_jsonb(v_token),
        v_idem_key, to_jsonb(v_idem),
        v_idem_created_key, to_jsonb(v_idem_created_at)
      )
      -- Clear prior uncertain flags when a safe reclaim/fresh claim proceeds.
      || jsonb_build_object(
        v_uncertain_key, to_jsonb(false)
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

COMMENT ON FUNCTION public.claim_public_inquiry_email_slot(uuid, text, boolean, int) IS
  'Atomic per-channel claim for public inquiry emails. Retry allows NULL/failed/skipped/pending/stale-sending; never reclaims sent_to_provider; blocks stale reclaim without provider_id after 24h idempotency window.';
