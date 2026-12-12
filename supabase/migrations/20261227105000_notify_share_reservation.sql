-- notify-share delivery limits, enforced atomically. The Edge Function (service role) reserves a delivery
-- before sending; the count-then-insert runs under per-actor and per-recipient advisory locks so parallel
-- requests cannot exceed the caps.
--   per actor:      20 / hour, 50 / day
--   per invite/share (by the same actor): 3 / day; one per 10-minute window (idempotency key)
--   per recipient (SHA-256 of the address, all senders): 3 / day, 10 / week
-- Also: at most one pending invite per property and email, so new invites cannot reset the per-target cap.
-- No rows are modified.

GRANT SELECT, INSERT, DELETE ON public.notify_share_deliveries TO service_role;

CREATE INDEX IF NOT EXISTS notify_share_deliveries_actor_created_idx
  ON public.notify_share_deliveries (actor_id, created_at);
CREATE INDEX IF NOT EXISTS notify_share_deliveries_recipient_created_idx
  ON public.notify_share_deliveries (recipient_email, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS pending_invites_one_pending_per_email
  ON public.pending_invites (property_id, lower(email))
  WHERE status = 'pending' AND property_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reserve_notify_share_delivery(
  p_actor uuid,
  p_key text,
  p_target_prefix text,
  p_recipient_hash text,
  p_entity uuid,
  p_is_invitation boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Always actor lock first, then recipient lock, so lock order is consistent.
  PERFORM pg_advisory_xact_lock(hashtextextended('notify_share_actor:' || p_actor::text, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('notify_share_recipient:' || p_recipient_hash, 0));

  IF EXISTS (SELECT 1 FROM notify_share_deliveries WHERE actor_id = p_actor AND idempotency_key = p_key) THEN
    RETURN 'duplicate';
  END IF;
  IF (SELECT count(*) FROM notify_share_deliveries WHERE actor_id = p_actor AND created_at > now() - interval '1 hour') >= 20
     OR (SELECT count(*) FROM notify_share_deliveries WHERE actor_id = p_actor AND created_at > now() - interval '1 day') >= 50
     OR (SELECT count(*) FROM notify_share_deliveries
         WHERE actor_id = p_actor AND left(idempotency_key, length(p_target_prefix)) = p_target_prefix
           AND created_at > now() - interval '1 day') >= 3
     OR (SELECT count(*) FROM notify_share_deliveries WHERE recipient_email = p_recipient_hash AND created_at > now() - interval '1 day') >= 3
     OR (SELECT count(*) FROM notify_share_deliveries WHERE recipient_email = p_recipient_hash AND created_at > now() - interval '7 days') >= 10 THEN
    RETURN 'rate_limited';
  END IF;

  INSERT INTO notify_share_deliveries (actor_id, idempotency_key, recipient_email, entity_id, is_invitation)
  VALUES (p_actor, p_key, p_recipient_hash, p_entity, p_is_invitation);
  RETURN 'ok';
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_notify_share_delivery(uuid, text, text, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_notify_share_delivery(uuid, text, text, text, uuid, boolean) TO service_role;
