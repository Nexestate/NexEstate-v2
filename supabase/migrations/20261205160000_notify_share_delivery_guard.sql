-- PR #3: DB-backed idempotency for notify-share (staging first; NOT production until approved).
-- Duplicate of supabase/draft/sql/20261205150000_notify_share_delivery_guard.sql

CREATE TABLE IF NOT EXISTS public.notify_share_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  entity_id UUID NOT NULL,
  is_invitation BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notify_share_deliveries_actor_idempotency UNIQUE (actor_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_notify_share_deliveries_actor_created
  ON public.notify_share_deliveries (actor_id, created_at DESC);

ALTER TABLE public.notify_share_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notify_share_deliveries FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.notify_share_deliveries TO service_role;
