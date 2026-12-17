-- Sprint C1: staff outbound replies + templates (BRANCH ONLY — do not apply to production without owner approval).
-- Target project when approved: ynpdtbgmbunntckqmcaf
-- Does NOT modify notify-public-inquiry claim keys or public inquiry email delivery columns.
-- Idempotency namespace: nexestate-reply-<reply_id>-<claim_token>

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 0) Extend admin_action_audit action types for support replies
-- ---------------------------------------------------------------------------
ALTER TABLE public.admin_action_audit
  DROP CONSTRAINT IF EXISTS admin_action_audit_action_type_check;
ALTER TABLE public.admin_action_audit
  ADD CONSTRAINT admin_action_audit_action_type_check CHECK (
    action_type IN (
      'assign_role',
      'ban_user',
      'unban_user',
      'revoke_sessions',
      'bootstrap_owner',
      'transfer_owner',
      'support_reply_send',
      'support_reply_retry'
    )
  );

-- ---------------------------------------------------------------------------
-- 1) Templates
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_reply_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('he', 'en')),
  name text NOT NULL,
  subject_template text NOT NULL,
  body_template text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_reply_templates_slug_locale_unique UNIQUE (slug, locale)
);

ALTER TABLE public.support_reply_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_reply_templates_select_admin ON public.support_reply_templates;
CREATE POLICY support_reply_templates_select_admin ON public.support_reply_templates
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON TABLE public.support_reply_templates FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.support_reply_templates FROM authenticated;
GRANT SELECT ON TABLE public.support_reply_templates TO authenticated;
GRANT ALL ON TABLE public.support_reply_templates TO service_role;

INSERT INTO public.support_reply_templates (slug, locale, name, subject_template, body_template)
VALUES
  (
    'general_ack',
    'he',
    'מענה כללי',
    'תשובה לפנייתך — {{subject}}',
    E'שלום {{name}},\n\nתודה שפנית ל-NexEstate.\n\n{{body}}\n\nבברכה,\nצוות NexEstate'
  ),
  (
    'general_ack',
    'en',
    'General reply',
    'Reply to your inquiry — {{subject}}',
    E'Hello {{name}},\n\nThank you for contacting NexEstate.\n\n{{body}}\n\nBest regards,\nThe NexEstate Team'
  ),
  (
    'need_more_info',
    'he',
    'בקשת פרטים נוספים',
    'נדרשים פרטים נוספים — {{subject}}',
    E'שלום {{name}},\n\nקיבלנו את פנייתך בנושא "{{subject}}".\nכדי להמשיך בטיפול נשמח לפרטים נוספים:\n\n{{body}}\n\nבברכה,\nצוות NexEstate'
  ),
  (
    'need_more_info',
    'en',
    'Request more information',
    'Additional details needed — {{subject}}',
    E'Hello {{name}},\n\nWe received your inquiry about "{{subject}}".\nTo continue, please share a few more details:\n\n{{body}}\n\nBest regards,\nThe NexEstate Team'
  )
ON CONFLICT (slug, locale) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2) Outbound replies
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_outbound_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id text NOT NULL,
  source text NOT NULL CHECK (source IN ('public', 'registered')),
  inquiry_id uuid REFERENCES public.public_site_inquiries(id) ON DELETE CASCADE,
  ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  recipient_email text NOT NULL,
  recipient_name text,
  subject text NOT NULL,
  body_text text NOT NULL,
  body_html text,
  body_hash text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('he', 'en')),
  template_id uuid REFERENCES public.support_reply_templates(id) ON DELETE SET NULL,
  channel text NOT NULL DEFAULT 'email' CHECK (channel = 'email'),
  provider text NOT NULL DEFAULT 'resend',
  provider_message_id text,
  idempotency_key text,
  idempotency_created_at timestamptz,
  delivery_status text NOT NULL DEFAULT 'queued'
    CHECK (delivery_status IN (
      'queued',
      'sending',
      'sent_to_provider',
      'failed',
      'skipped_no_provider',
      'skipped_no_recipient',
      'delivery_uncertain'
    )),
  claim_token uuid,
  claimed_at timestamptz,
  delivery_uncertain boolean NOT NULL DEFAULT false,
  delivery_uncertain_at timestamptz,
  delivery_uncertain_reason text,
  error_code text,
  thread_message_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_outbound_replies_source_fk CHECK (
    (source = 'public' AND inquiry_id IS NOT NULL AND ticket_id IS NULL)
    OR (source = 'registered' AND ticket_id IS NOT NULL AND inquiry_id IS NULL)
  ),
  CONSTRAINT support_outbound_replies_action_id_unique UNIQUE (action_id),
  CONSTRAINT support_outbound_replies_idempotency_unique UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS support_outbound_replies_inquiry_idx
  ON public.support_outbound_replies (inquiry_id, created_at DESC)
  WHERE inquiry_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS support_outbound_replies_ticket_idx
  ON public.support_outbound_replies (ticket_id, created_at DESC)
  WHERE ticket_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS support_outbound_replies_status_idx
  ON public.support_outbound_replies (delivery_status, updated_at DESC);

ALTER TABLE public.support_outbound_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_outbound_replies_select_admin ON public.support_outbound_replies;
CREATE POLICY support_outbound_replies_select_admin ON public.support_outbound_replies
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON TABLE public.support_outbound_replies FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.support_outbound_replies FROM authenticated;
GRANT SELECT ON TABLE public.support_outbound_replies TO authenticated;
GRANT ALL ON TABLE public.support_outbound_replies TO service_role;

-- ---------------------------------------------------------------------------
-- 3) Helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_reply_body_hash(p_body text, p_subject text, p_recipient text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions, pg_temp
AS $$
  SELECT encode(
    extensions.digest(
      coalesce(p_body, '') || E'\n' || coalesce(p_subject, '') || E'\n' || lower(coalesce(p_recipient, '')),
      'sha256'
    ),
    'hex'
  );
$$;

REVOKE ALL ON FUNCTION public.support_reply_body_hash(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_reply_body_hash(text, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public._support_reply_audit(
  p_action_id text,
  p_actor uuid,
  p_action_type text,
  p_previous jsonb,
  p_new jsonb,
  p_reason text,
  p_result text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.admin_action_audit (
    action_id, actor_id, target_id, action_type, previous_value, new_value, reason, result
  ) VALUES (
    p_action_id, p_actor, NULL, p_action_type,
    coalesce(p_previous, '{}'::jsonb),
    coalesce(p_new, '{}'::jsonb),
    p_reason,
    p_result
  );
END;
$$;

REVOKE ALL ON FUNCTION public._support_reply_audit(text, uuid, text, jsonb, jsonb, text, text) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4) List templates (admin)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_support_reply_templates()
RETURNS SETOF public.support_reply_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  RETURN QUERY
  SELECT t.*
  FROM public.support_reply_templates t
  WHERE t.is_active = true
  ORDER BY t.locale, t.slug;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_support_reply_templates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_support_reply_templates() TO authenticated;

-- ---------------------------------------------------------------------------
-- 5) List replies for a support item (admin)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_support_outbound_replies(
  p_source text,
  p_inquiry_id uuid DEFAULT NULL,
  p_ticket_id uuid DEFAULT NULL
)
RETURNS SETOF public.support_outbound_replies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  IF p_source NOT IN ('public', 'registered') THEN
    RAISE EXCEPTION 'invalid_source' USING ERRCODE = 'P0001';
  END IF;
  IF p_source = 'public' THEN
    IF p_inquiry_id IS NULL THEN
      RAISE EXCEPTION 'inquiry_required' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY
    SELECT r.*
    FROM public.support_outbound_replies r
    WHERE r.source = 'public' AND r.inquiry_id = p_inquiry_id
    ORDER BY r.created_at ASC;
  ELSE
    IF p_ticket_id IS NULL THEN
      RAISE EXCEPTION 'ticket_required' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY
    SELECT r.*
    FROM public.support_outbound_replies r
    WHERE r.source = 'registered' AND r.ticket_id = p_ticket_id
    ORDER BY r.created_at ASC;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_support_outbound_replies(text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_support_outbound_replies(text, uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6) Create queued outbound reply (admin) — does not send email
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_support_outbound_reply(
  p_source text,
  p_inquiry_id uuid,
  p_ticket_id uuid,
  p_subject text,
  p_body_text text,
  p_locale text,
  p_template_id uuid DEFAULT NULL,
  p_action_id text DEFAULT NULL,
  p_thread_message_id uuid DEFAULT NULL
)
RETURNS public.support_outbound_replies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_row public.support_outbound_replies%ROWTYPE;
  v_email text;
  v_name text;
  v_action text;
  v_hash text;
  v_subj text;
  v_body text;
BEGIN
  IF v_actor IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  IF p_source NOT IN ('public', 'registered') THEN
    RAISE EXCEPTION 'invalid_source' USING ERRCODE = 'P0001';
  END IF;
  IF p_locale NOT IN ('he', 'en') THEN
    RAISE EXCEPTION 'invalid_locale' USING ERRCODE = 'P0001';
  END IF;

  v_subj := nullif(trim(coalesce(p_subject, '')), '');
  v_body := nullif(trim(coalesce(p_body_text, '')), '');
  IF v_subj IS NULL OR v_body IS NULL THEN
    RAISE EXCEPTION 'subject_body_required' USING ERRCODE = 'P0001';
  END IF;
  -- Header injection / HTML payload guards (plain-text replies only).
  IF v_subj ~ E'[\\r\\n\\x00]' THEN
    RAISE EXCEPTION 'invalid_subject' USING ERRCODE = 'P0001';
  END IF;
  IF v_body ~* '<[[:space:]]*/?[[:space:]]*[a-z!]' OR v_body ~ E'\\x00' THEN
    RAISE EXCEPTION 'html_not_allowed' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(v_body) > 20000 OR char_length(v_subj) > 300 THEN
    RAISE EXCEPTION 'message_too_long' USING ERRCODE = 'P0001';
  END IF;

  -- Server-side rate limit: max 10 queued/sent creates per admin per minute.
  IF (
    SELECT count(*) FROM public.support_outbound_replies r
    WHERE r.author_id = v_actor
      AND r.created_at > now() - interval '1 minute'
  ) >= 10 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  IF p_source = 'public' THEN
    IF p_inquiry_id IS NULL OR p_ticket_id IS NOT NULL THEN
      RAISE EXCEPTION 'invalid_source_ids' USING ERRCODE = 'P0001';
    END IF;
    SELECT i.email, i.full_name INTO v_email, v_name
    FROM public.public_site_inquiries i
    WHERE i.id = p_inquiry_id;
    IF v_email IS NULL THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    IF p_ticket_id IS NULL OR p_inquiry_id IS NOT NULL THEN
      RAISE EXCEPTION 'invalid_source_ids' USING ERRCODE = 'P0001';
    END IF;
    SELECT nullif(trim(p.email), ''),
           coalesce(nullif(trim(p.full_name), ''), 'User')
      INTO v_email, v_name
    FROM public.support_tickets t
    JOIN public.profiles p ON p.id = t.user_id
    WHERE t.id = p_ticket_id;
    IF NOT FOUND OR v_email IS NULL THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_action := coalesce(nullif(trim(p_action_id), ''), gen_random_uuid()::text);
  v_hash := public.support_reply_body_hash(v_body, v_subj, v_email);

  INSERT INTO public.support_outbound_replies (
    action_id, source, inquiry_id, ticket_id, author_id,
    recipient_email, recipient_name, subject, body_text, body_hash,
    locale, template_id, delivery_status, thread_message_id
  ) VALUES (
    v_action, p_source,
    CASE WHEN p_source = 'public' THEN p_inquiry_id ELSE NULL END,
    CASE WHEN p_source = 'registered' THEN p_ticket_id ELSE NULL END,
    v_actor, lower(trim(v_email)), v_name, v_subj, v_body, v_hash,
    p_locale, p_template_id, 'queued', p_thread_message_id
  )
  RETURNING * INTO v_row;

  PERFORM public._support_reply_audit(
    v_action,
    v_actor,
    'support_reply_send',
    '{}'::jsonb,
    jsonb_build_object(
      'reply_id', v_row.id,
      'source', v_row.source,
      'inquiry_id', v_row.inquiry_id,
      'ticket_id', v_row.ticket_id,
      'delivery_status', 'queued',
      'locale', v_row.locale
    ),
    'queued',
    'success'
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_support_outbound_reply(text, uuid, uuid, text, text, text, uuid, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_support_outbound_reply(text, uuid, uuid, text, text, text, uuid, text, uuid)
  TO authenticated;

-- ---------------------------------------------------------------------------
-- 7) Atomic claim for outbound reply send/retry (service_role + admin via Edge)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_support_outbound_reply(
  p_reply_id uuid,
  p_retry boolean DEFAULT false,
  p_expected_body_hash text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  action_id text,
  source text,
  inquiry_id uuid,
  ticket_id uuid,
  author_id uuid,
  recipient_email text,
  recipient_name text,
  subject text,
  body_text text,
  body_html text,
  body_hash text,
  locale text,
  delivery_status text,
  claimed boolean,
  claim_token uuid,
  idempotency_key text,
  provider_message_id text,
  delivery_uncertain boolean,
  outcome text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.support_outbound_replies%ROWTYPE;
  v_ok boolean := false;
  v_sending_stale boolean := false;
  v_token uuid := NULL;
  v_idem text := NULL;
  v_uncertain boolean := false;
  v_outcome text := 'not_eligible';
  v_idem_age_hours numeric := NULL;
BEGIN
  -- Callable by service_role (Edge) or authenticated admin. Fail-closed.
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND (auth.uid() IS NULL OR NOT public.is_admin()) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_row
  FROM public.support_outbound_replies r
  WHERE r.id = p_reply_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Refuse claim if caller supplies a hash that does not match stored content.
  IF p_expected_body_hash IS NOT NULL AND p_expected_body_hash <> v_row.body_hash THEN
    RAISE EXCEPTION 'body_hash_mismatch' USING ERRCODE = 'P0001';
  END IF;

  -- Never allow a different content payload under the same action/idempotency.
  IF v_row.delivery_status = 'sent_to_provider' THEN
    v_outcome := 'already_complete';
    id := v_row.id; action_id := v_row.action_id; source := v_row.source;
    inquiry_id := v_row.inquiry_id; ticket_id := v_row.ticket_id; author_id := v_row.author_id;
    recipient_email := v_row.recipient_email; recipient_name := v_row.recipient_name;
    subject := v_row.subject; body_text := v_row.body_text; body_html := v_row.body_html;
    body_hash := v_row.body_hash; locale := v_row.locale; delivery_status := v_row.delivery_status;
    claimed := false; claim_token := NULL; idempotency_key := v_row.idempotency_key;
    provider_message_id := v_row.provider_message_id; delivery_uncertain := v_row.delivery_uncertain;
    outcome := v_outcome;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_row.delivery_uncertain OR v_row.delivery_status = 'delivery_uncertain' THEN
    v_outcome := 'delivery_uncertain';
    id := v_row.id; action_id := v_row.action_id; source := v_row.source;
    inquiry_id := v_row.inquiry_id; ticket_id := v_row.ticket_id; author_id := v_row.author_id;
    recipient_email := v_row.recipient_email; recipient_name := v_row.recipient_name;
    subject := v_row.subject; body_text := v_row.body_text; body_html := v_row.body_html;
    body_hash := v_row.body_hash; locale := v_row.locale; delivery_status := v_row.delivery_status;
    claimed := false; claim_token := NULL; idempotency_key := v_row.idempotency_key;
    provider_message_id := v_row.provider_message_id; delivery_uncertain := true;
    outcome := v_outcome;
    RETURN NEXT;
    RETURN;
  END IF;

  -- Provider already returned an id while row is still "sending": do not resend; force uncertain.
  IF v_row.delivery_status = 'sending' AND coalesce(v_row.provider_message_id, '') <> '' THEN
    UPDATE public.support_outbound_replies r
    SET delivery_status = 'delivery_uncertain',
        delivery_uncertain = true,
        delivery_uncertain_at = now(),
        delivery_uncertain_reason = 'provider_id_present_before_finalize',
        updated_at = now()
    WHERE r.id = p_reply_id
    RETURNING * INTO v_row;
    v_outcome := 'delivery_uncertain';
    id := v_row.id; action_id := v_row.action_id; source := v_row.source;
    inquiry_id := v_row.inquiry_id; ticket_id := v_row.ticket_id; author_id := v_row.author_id;
    recipient_email := v_row.recipient_email; recipient_name := v_row.recipient_name;
    subject := v_row.subject; body_text := v_row.body_text; body_html := v_row.body_html;
    body_hash := v_row.body_hash; locale := v_row.locale; delivery_status := v_row.delivery_status;
    claimed := false; claim_token := NULL; idempotency_key := v_row.idempotency_key;
    provider_message_id := v_row.provider_message_id; delivery_uncertain := true;
    outcome := v_outcome;
    RETURN NEXT;
    RETURN;
  END IF;

  v_sending_stale :=
    v_row.delivery_status = 'sending'
    AND coalesce(v_row.claimed_at, v_row.created_at) < now() - interval '5 minutes';

  -- Retry may mint a NEW idempotency key only after a definitive prior failure (not uncertain / not in-flight).
  IF p_retry THEN
    IF v_row.delivery_status IN ('queued', 'failed', 'skipped_no_provider', 'skipped_no_recipient') THEN
      v_ok := true;
    ELSIF v_sending_stale THEN
      -- Stale sending: reclaim with SAME key only (handled below); never invent a new key blindly.
      v_ok := true;
    END IF;
  ELSE
    IF v_row.delivery_status = 'queued' OR v_sending_stale THEN
      v_ok := true;
    ELSIF v_row.delivery_status = 'sending' AND NOT v_sending_stale THEN
      v_outcome := 'in_progress';
    END IF;
  END IF;

  -- Stale sending without provider_id: only reclaim while Resend may still hold the key (24h).
  -- After the provider idempotency window, mark uncertain — do not mint a replacement key.
  IF v_ok AND v_sending_stale AND coalesce(v_row.provider_message_id, '') = '' THEN
    IF coalesce(v_row.idempotency_key, '') <> '' THEN
      v_idem_age_hours := extract(epoch FROM (now() - coalesce(v_row.idempotency_created_at, v_row.claimed_at, v_row.created_at))) / 3600.0;
      IF v_idem_age_hours > 24 THEN
        v_uncertain := true;
        v_ok := false;
      END IF;
    ELSE
      v_uncertain := true;
      v_ok := false;
    END IF;
  END IF;

  IF v_uncertain THEN
    UPDATE public.support_outbound_replies r
    SET delivery_status = 'delivery_uncertain',
        delivery_uncertain = true,
        delivery_uncertain_at = now(),
        delivery_uncertain_reason = 'idempotency_window_expired_or_missing',
        updated_at = now()
    WHERE r.id = p_reply_id
    RETURNING * INTO v_row;
    v_outcome := 'delivery_uncertain';
  ELSIF v_ok THEN
    v_token := gen_random_uuid();
    IF v_sending_stale AND coalesce(v_row.idempotency_key, '') <> '' THEN
      v_idem := v_row.idempotency_key;
    ELSE
      -- Dedicated reply namespace — never reuse Sprint A inquiry keys.
      v_idem := 'nexestate-reply-' || p_reply_id::text || '-' || v_token::text;
    END IF;

    UPDATE public.support_outbound_replies r
    SET delivery_status = 'sending',
        claim_token = v_token,
        claimed_at = now(),
        idempotency_key = v_idem,
        idempotency_created_at = CASE
          WHEN v_sending_stale AND r.idempotency_created_at IS NOT NULL THEN r.idempotency_created_at
          ELSE now()
        END,
        delivery_uncertain = false,
        delivery_uncertain_reason = NULL,
        error_code = NULL,
        updated_at = now()
    WHERE r.id = p_reply_id
    RETURNING * INTO v_row;

    v_outcome := CASE WHEN p_retry THEN 'retry_claimed' ELSE 'claimed' END;
  END IF;

  id := v_row.id; action_id := v_row.action_id; source := v_row.source;
  inquiry_id := v_row.inquiry_id; ticket_id := v_row.ticket_id; author_id := v_row.author_id;
  recipient_email := v_row.recipient_email; recipient_name := v_row.recipient_name;
  subject := v_row.subject; body_text := v_row.body_text; body_html := v_row.body_html;
  body_hash := v_row.body_hash; locale := v_row.locale; delivery_status := v_row.delivery_status;
  claimed := v_ok; claim_token := CASE WHEN v_ok THEN v_token ELSE NULL END;
  idempotency_key := CASE WHEN v_ok THEN v_idem ELSE v_row.idempotency_key END;
  provider_message_id := v_row.provider_message_id; delivery_uncertain := v_row.delivery_uncertain;
  outcome := v_outcome;
  RETURN NEXT;
END;
$$;

-- Internal claim RPC: Edge (service_role) only — not callable by browser JWT.
REVOKE ALL ON FUNCTION public.claim_support_outbound_reply(uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_support_outbound_reply(uuid, boolean, text)
  TO service_role;

-- ---------------------------------------------------------------------------
-- 8) Finalize claim (token-matched)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finalize_support_outbound_reply(
  p_reply_id uuid,
  p_claim_token uuid,
  p_status text,
  p_provider_message_id text DEFAULT NULL,
  p_body_html text DEFAULT NULL,
  p_error_code text DEFAULT NULL
)
RETURNS public.support_outbound_replies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.support_outbound_replies%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND (auth.uid() IS NULL OR NOT public.is_admin()) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;

  IF p_status NOT IN (
    'sent_to_provider', 'failed', 'skipped_no_provider', 'skipped_no_recipient', 'delivery_uncertain'
  ) THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_row
  FROM public.support_outbound_replies r
  WHERE r.id = p_reply_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;

  IF v_row.claim_token IS DISTINCT FROM p_claim_token THEN
    RAISE EXCEPTION 'claim_token_mismatch' USING ERRCODE = 'P0001';
  END IF;

  -- Do not overwrite a successful provider handoff with a later failed/uncertain finalize.
  IF v_row.delivery_status = 'sent_to_provider' THEN
    RETURN v_row;
  END IF;

  -- Terminal uncertain stays sticky; refuse downgrade/overwrite from a stale caller.
  IF v_row.delivery_status = 'delivery_uncertain' OR v_row.delivery_uncertain THEN
    RETURN v_row;
  END IF;

  UPDATE public.support_outbound_replies r
  SET delivery_status = p_status,
      provider_message_id = coalesce(p_provider_message_id, r.provider_message_id),
      body_html = coalesce(p_body_html, r.body_html),
      error_code = p_error_code,
      delivery_uncertain = (p_status = 'delivery_uncertain'),
      delivery_uncertain_at = CASE WHEN p_status = 'delivery_uncertain' THEN now() ELSE r.delivery_uncertain_at END,
      delivery_uncertain_reason = CASE
        WHEN p_status = 'delivery_uncertain' THEN coalesce(p_error_code, r.delivery_uncertain_reason)
        ELSE r.delivery_uncertain_reason
      END,
      updated_at = now()
  WHERE r.id = p_reply_id
    AND r.claim_token IS NOT DISTINCT FROM p_claim_token
    AND r.delivery_status IS DISTINCT FROM 'sent_to_provider'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    SELECT * INTO v_row FROM public.support_outbound_replies WHERE id = p_reply_id;
    RETURN v_row;
  END IF;

  PERFORM public._support_reply_audit(
    v_row.action_id,
    v_row.author_id,
    CASE WHEN p_status = 'failed' OR p_status = 'delivery_uncertain' THEN 'support_reply_retry' ELSE 'support_reply_send' END,
    jsonb_build_object('delivery_status', 'sending'),
    jsonb_build_object(
      'reply_id', v_row.id,
      'delivery_status', v_row.delivery_status,
      'provider_message_id', v_row.provider_message_id,
      'error_code', v_row.error_code
    ),
    p_status,
    CASE
      WHEN p_status = 'sent_to_provider' THEN 'success'
      WHEN p_status = 'delivery_uncertain' THEN 'partial'
      ELSE 'error'
    END
  );

  RETURN v_row;
END;
$$;

-- Internal finalize RPC: Edge (service_role) only — not callable by browser JWT.
REVOKE ALL ON FUNCTION public.finalize_support_outbound_reply(uuid, uuid, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_support_outbound_reply(uuid, uuid, text, text, text, text)
  TO service_role;

COMMENT ON TABLE public.support_outbound_replies IS
  'Sprint C1 staff email replies. Separate idempotency namespace from public inquiry notify (Sprint A).';
COMMENT ON FUNCTION public.claim_support_outbound_reply(uuid, boolean, text) IS
  'Atomic claim for staff outbound reply send/retry. Blocks uncertain stale reclaim after 24h; never reuses Sprint A inquiry keys.';
