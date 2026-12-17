-- Public inquiry email delivery metadata + atomic claim helpers.
-- Target: NexEstate Supabase ref ynpdtbgmbunntckqmcaf
-- Local-first; production needs owner approval.
-- Does not change submit_public_site_inquiry validation/rate limits.
-- Email failure never deletes inquiry rows.
-- Existing rows keep NULL delivery status — no automatic email on deploy.

ALTER TABLE public.public_site_inquiries
  ADD COLUMN IF NOT EXISTS visitor_email_status text,
  ADD COLUMN IF NOT EXISTS admin_email_status text,
  ADD COLUMN IF NOT EXISTS email_delivery jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.public_site_inquiries
  DROP CONSTRAINT IF EXISTS public_site_inquiries_visitor_email_status_check,
  DROP CONSTRAINT IF EXISTS public_site_inquiries_admin_email_status_check;

ALTER TABLE public.public_site_inquiries
  ADD CONSTRAINT public_site_inquiries_visitor_email_status_check
  CHECK (
    visitor_email_status IS NULL
    OR visitor_email_status IN (
      'pending',
      'sending',
      'sent_to_provider',
      'failed',
      'skipped_no_provider',
      'skipped_no_recipient',
      'duplicate_suppressed'
    )
  ),
  ADD CONSTRAINT public_site_inquiries_admin_email_status_check
  CHECK (
    admin_email_status IS NULL
    OR admin_email_status IN (
      'pending',
      'sending',
      'sent_to_provider',
      'failed',
      'skipped_no_provider',
      'skipped_no_recipient',
      'duplicate_suppressed'
    )
  );

COMMENT ON COLUMN public.public_site_inquiries.visitor_email_status IS
  'Provider acceptance only — not inbox verification';
COMMENT ON COLUMN public.public_site_inquiries.admin_email_status IS
  'Provider acceptance only — not inbox verification';

-- Atomic independent claim for visitor or admin notification channel.
-- Initial: only NULL (or legacy pending) slots; optional max-age gate.
-- Retry: failed / skipped_* only; service_role Edge enforces admin JWT separately.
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
  claimed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.public_site_inquiries%ROWTYPE;
  v_ok boolean := false;
BEGIN
  IF p_channel NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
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
    RETURN NEXT;
    RETURN;
  END IF;

  -- Stale in-flight 'sending' (>5 min) may be reclaimed to avoid permanent lock after crash.
  IF p_channel = 'visitor' THEN
    IF p_retry THEN
      IF v_row.visitor_email_status IN (
        'failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending', 'sending'
      ) THEN
        UPDATE public.public_site_inquiries AS i
        SET visitor_email_status = 'sending',
            email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
              || jsonb_build_object('visitor_claimed_at', to_jsonb(now()))
        WHERE i.id = p_inquiry_id
        RETURNING i.* INTO v_row;
        v_ok := true;
      END IF;
    ELSE
      IF v_row.visitor_email_status IS NULL
         OR v_row.visitor_email_status = 'pending'
         OR (
           v_row.visitor_email_status = 'sending'
           AND coalesce((v_row.email_delivery->>'visitor_claimed_at')::timestamptz, v_row.created_at)
             < now() - interval '5 minutes'
         ) THEN
        UPDATE public.public_site_inquiries AS i
        SET visitor_email_status = 'sending',
            email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
              || jsonb_build_object('visitor_claimed_at', to_jsonb(now()))
        WHERE i.id = p_inquiry_id
        RETURNING i.* INTO v_row;
        v_ok := true;
      END IF;
    END IF;
  ELSE
    IF p_retry THEN
      IF v_row.admin_email_status IN (
        'failed', 'skipped_no_provider', 'skipped_no_recipient', 'pending', 'sending'
      ) THEN
        UPDATE public.public_site_inquiries AS i
        SET admin_email_status = 'sending',
            email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
              || jsonb_build_object('admin_claimed_at', to_jsonb(now()))
        WHERE i.id = p_inquiry_id
        RETURNING i.* INTO v_row;
        v_ok := true;
      END IF;
    ELSE
      IF v_row.admin_email_status IS NULL
         OR v_row.admin_email_status = 'pending'
         OR (
           v_row.admin_email_status = 'sending'
           AND coalesce((v_row.email_delivery->>'admin_claimed_at')::timestamptz, v_row.created_at)
             < now() - interval '5 minutes'
         ) THEN
        UPDATE public.public_site_inquiries AS i
        SET admin_email_status = 'sending',
            email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
              || jsonb_build_object('admin_claimed_at', to_jsonb(now()))
        WHERE i.id = p_inquiry_id
        RETURNING i.* INTO v_row;
        v_ok := true;
      END IF;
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
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_public_inquiry_email_slot(uuid, text, boolean, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_public_inquiry_email_slot(uuid, text, boolean, int)
  TO service_role;

-- Finalize one channel after provider attempt (independent of the other channel).
CREATE OR REPLACE FUNCTION public.finalize_public_inquiry_email_slot(
  p_inquiry_id uuid,
  p_channel text,
  p_status text,
  p_delivery_patch jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_channel NOT IN ('visitor', 'admin') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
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

  IF p_channel = 'visitor' THEN
    UPDATE public.public_site_inquiries AS i
    SET visitor_email_status = p_status,
        email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
          || coalesce(p_delivery_patch, '{}'::jsonb)
          || jsonb_build_object('updated_at', to_jsonb(now()))
    WHERE i.id = p_inquiry_id
      AND i.visitor_email_status = 'sending';
  ELSE
    UPDATE public.public_site_inquiries AS i
    SET admin_email_status = p_status,
        email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
          || coalesce(p_delivery_patch, '{}'::jsonb)
          || jsonb_build_object('updated_at', to_jsonb(now()))
    WHERE i.id = p_inquiry_id
      AND i.admin_email_status = 'sending';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_public_inquiry_email_slot(uuid, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_public_inquiry_email_slot(uuid, text, text, jsonb)
  TO service_role;

-- One-shot in-app admin notification claim (independent of email success).
CREATE OR REPLACE FUNCTION public.claim_public_inquiry_inapp_notify(p_inquiry_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claimed boolean := false;
BEGIN
  UPDATE public.public_site_inquiries AS i
  SET email_delivery = coalesce(i.email_delivery, '{}'::jsonb)
    || jsonb_build_object('inapp_notified_at', to_jsonb(now()))
  WHERE i.id = p_inquiry_id
    AND coalesce(i.email_delivery->>'inapp_notified_at', '') = ''
  RETURNING true INTO v_claimed;

  RETURN coalesce(v_claimed, false);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_public_inquiry_inapp_notify(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_public_inquiry_inapp_notify(uuid)
  TO service_role;
