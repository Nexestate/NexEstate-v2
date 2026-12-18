-- HELD — NOT applied by Supabase CLI from migrations-held/.
-- C2 inbound durable idempotency + audit spine. Apply only after owner C2 production gate.
-- Target when approved: NexEstate ynpdtbgmbunntckqmcaf only.
-- Edge MUST fail closed if this table is missing (no in-memory replay fallback).

CREATE TABLE IF NOT EXISTS public.support_inbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL,
  provider text NOT NULL DEFAULT 'resend',
  provider_email_id text,
  provider_event_id text NOT NULL,
  reply_id uuid REFERENCES public.support_outbound_replies(id) ON DELETE SET NULL,
  inquiry_id uuid REFERENCES public.public_site_inquiries(id) ON DELETE SET NULL,
  ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE SET NULL,
  from_email text,
  subject text,
  body_text text,
  body_html text,
  thread_match_kind text,
  thread_match_via text,
  quarantine_reason text,
  attachment_meta jsonb NOT NULL DEFAULT '[]'::jsonb,
  audit_detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  processing_status text NOT NULL DEFAULT 'reserved'
    CHECK (processing_status IN ('reserved', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_inbound_messages_idempotency_unique UNIQUE (idempotency_key),
  CONSTRAINT support_inbound_messages_provider_event_unique UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS support_inbound_messages_inquiry_idx
  ON public.support_inbound_messages (inquiry_id, created_at DESC)
  WHERE inquiry_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_inbound_messages_reply_idx
  ON public.support_inbound_messages (reply_id, created_at DESC)
  WHERE reply_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS support_inbound_messages_ticket_idx
  ON public.support_inbound_messages (ticket_id, created_at DESC)
  WHERE ticket_id IS NOT NULL;

ALTER TABLE public.support_inbound_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_inbound_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_inbound_messages TO service_role;

COMMENT ON TABLE public.support_inbound_messages IS
  'C2 inbound provider events; idempotency_key = Svix svix-id. Insert reserved row before business processing. service_role only.';

-- Fail-closed ingest until explicit enable after C2 UAT.
INSERT INTO public.support_runtime_flags (key, value)
VALUES ('support_inbound_ingest_disabled', 'true')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = now();
