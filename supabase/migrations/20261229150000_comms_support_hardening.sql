-- Communication security hardening (local-first; production requires owner approval).
-- Target: NexEstate Supabase ref ynpdtbgmbunntckqmcaf
-- After: 20261229145000_support_ticket_messages
-- Fixes: privileged ticket UPDATE bypass, direct message INSERT bypass, missing inquiry status RPC.
-- Preserves: owner close/reopen via set_my_support_ticket_status; replies via append_support_ticket_message.

-- ---------------------------------------------------------------------------
-- 1) Force support_ticket_messages writes through append_support_ticket_message
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users insert messages on own tickets" ON public.support_ticket_messages;
DROP POLICY IF EXISTS "Admins manage support messages" ON public.support_ticket_messages;
DROP POLICY IF EXISTS "Users read messages on own tickets" ON public.support_ticket_messages;
DROP POLICY IF EXISTS "Admins read support messages" ON public.support_ticket_messages;
DROP POLICY IF EXISTS "Admins update support messages" ON public.support_ticket_messages;
DROP POLICY IF EXISTS "Admins delete support messages" ON public.support_ticket_messages;

CREATE POLICY "Users read messages on own tickets" ON public.support_ticket_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins read support messages" ON public.support_ticket_messages
  FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins update support messages" ON public.support_ticket_messages
  FOR UPDATE USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete support messages" ON public.support_ticket_messages
  FOR DELETE USING (public.is_admin());

REVOKE ALL ON public.support_ticket_messages FROM PUBLIC, anon;
REVOKE INSERT ON public.support_ticket_messages FROM authenticated;
GRANT SELECT ON public.support_ticket_messages TO authenticated;
GRANT ALL ON public.support_ticket_messages TO service_role;

-- ---------------------------------------------------------------------------
-- 2) Block non-admin table UPDATEs of privileged fields; owner lifecycle via RPC
-- Invoker rights: current_user is authenticated/anon for PostgREST; SECURITY DEFINER
-- RPCs run as postgres and are not blocked (same pattern as properties_guard_ownership).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users update own support tickets" ON public.support_tickets;

CREATE OR REPLACE FUNCTION public.support_tickets_owner_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes
     OR NEW.assigned_admin IS DISTINCT FROM OLD.assigned_admin
     OR NEW.priority IS DISTINCT FROM OLD.priority
     OR NEW.subject IS DISTINCT FROM OLD.subject
     OR NEW.message IS DISTINCT FROM OLD.message
     OR NEW.status IS DISTINCT FROM OLD.status
  THEN
    RAISE EXCEPTION 'forbidden_privileged_fields' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_support_tickets_owner_update_guard ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_owner_update_guard
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.support_tickets_owner_update_guard();

REVOKE ALL ON FUNCTION public.support_tickets_owner_update_guard() FROM PUBLIC, anon, authenticated;

-- Owner-authorized close / reopen (status only). Does not expose admin_notes.
CREATE OR REPLACE FUNCTION public.set_my_support_ticket_status(
  p_ticket_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF p_status NOT IN ('open', 'resolved') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = 'P0001';
  END IF;

  SELECT user_id INTO v_owner
  FROM public.support_tickets
  WHERE id = p_ticket_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ticket_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_owner <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.support_tickets
  SET status = p_status,
      updated_at = now()
  WHERE id = p_ticket_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_support_ticket_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_support_ticket_status(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3) append_support_ticket_message — deep-link + empty-body check
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.append_support_ticket_message(
  p_ticket_id UUID,
  p_body TEXT,
  p_as_staff BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_ticket support_tickets%ROWTYPE;
  v_msg_id UUID;
  v_staff BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_ticket FROM support_tickets WHERE id = p_ticket_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ticket_not_found';
  END IF;

  v_staff := COALESCE(p_as_staff, false) AND public.is_admin();
  IF NOT v_staff AND v_ticket.user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_staff AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF char_length(trim(coalesce(p_body, ''))) = 0 THEN
    RAISE EXCEPTION 'empty_message';
  END IF;
  IF char_length(trim(p_body)) > 4000 THEN
    RAISE EXCEPTION 'message_too_long';
  END IF;

  IF (
    SELECT count(*) FROM support_ticket_messages
    WHERE ticket_id = p_ticket_id AND author_id = v_uid
      AND created_at > NOW() - INTERVAL '1 minute'
  ) >= 8 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  INSERT INTO support_ticket_messages (ticket_id, author_id, body, is_staff)
  VALUES (p_ticket_id, v_uid, trim(p_body), v_staff)
  RETURNING id INTO v_msg_id;

  UPDATE support_tickets
  SET updated_at = NOW(),
      status = CASE WHEN v_staff AND status = 'open' THEN 'in_progress' ELSE status END
  WHERE id = p_ticket_id;

  IF v_staff AND v_ticket.user_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, message, severity, link, is_read)
    VALUES (
      v_ticket.user_id,
      'support',
      'תשובה בפניית תמיכה',
      left(trim(p_body), 200),
      'info',
      '/broker/settings?tab=support',
      false
    );
  END IF;

  RETURN v_msg_id;
END;
$$;

REVOKE ALL ON FUNCTION public.append_support_ticket_message(UUID, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.append_support_ticket_message(UUID, TEXT, BOOLEAN) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4) Admin-only public inquiry status RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_public_site_inquiry_status(
  p_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  IF p_status NOT IN ('new', 'reviewed', 'closed') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.public_site_inquiries
  SET status = p_status
  WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_public_site_inquiry_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_public_site_inquiry_status(uuid, text) TO authenticated;
