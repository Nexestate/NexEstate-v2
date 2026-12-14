-- IMMUTABLE RECORD: SQL body executed on production (ynpdtbgmbunntckqmcaf) on ~2026-12-14
-- via production-apply-sql.mjs for ledger version 20261229100000.
-- Do NOT edit. Local repo dev uses supabase/migrations/20261229120000_wave_b_plus_invite_notify_v2.sql instead.
-- Diff vs local: notifications.type uses literal 'agency_invite' (invalid on production notification_type enum).

CREATE OR REPLACE FUNCTION public.internal_enqueue_user_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO notifications (user_id, type, title, message, severity, link, is_read)
  VALUES (p_user_id, p_type, p_title, p_message, 'info', p_link, false);
END;
$$;

REVOKE ALL ON FUNCTION public.internal_enqueue_user_notification(uuid, text, text, text, text) FROM PUBLIC;

-- (invite_agency_member and my_agency_memberships identical to 20261229100000 repo file except line below)