-- Sprint C1 edge gate helpers (BRANCH ONLY — do not apply to production without owner approval).
-- Target when approved: ynpdtbgmbunntckqmcaf
-- Adds measurable mock/provider attempt log + runtime kill switch readable by Edge.

CREATE TABLE IF NOT EXISTS public.support_runtime_flags (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_runtime_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_runtime_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_runtime_flags TO service_role;

-- Fail-closed default: staff reply email is blocked until explicitly enabled after release UAT.
INSERT INTO public.support_runtime_flags (key, value)
VALUES ('support_reply_send_disabled', 'true')
ON CONFLICT (key) DO UPDATE
SET value = 'true',
    updated_at = now();

CREATE TABLE IF NOT EXISTS public.support_reply_provider_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reply_id uuid NOT NULL REFERENCES public.support_outbound_replies(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  provider text NOT NULL,
  outcome text NOT NULL,
  provider_message_id text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_reply_provider_attempts_reply_idx
  ON public.support_reply_provider_attempts (reply_id, created_at DESC);

ALTER TABLE public.support_reply_provider_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_reply_provider_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_reply_provider_attempts TO service_role;

COMMENT ON TABLE public.support_runtime_flags IS
  'Runtime flags for support reply Edge (e.g. support_reply_send_disabled). service_role only.';
COMMENT ON TABLE public.support_reply_provider_attempts IS
  'Measurable provider send attempts for staff replies (local mock + production Resend). service_role only.';
