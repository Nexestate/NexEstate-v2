-- Thread replies on support tickets (authenticated users + admins). Local-ready; not production-approved.

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0),
  is_staff BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages(ticket_id, created_at);

ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read messages on own tickets" ON support_ticket_messages;
DROP POLICY IF EXISTS "Users insert messages on own tickets" ON support_ticket_messages;
DROP POLICY IF EXISTS "Admins manage support messages" ON support_ticket_messages;

CREATE POLICY "Users read messages on own tickets" ON support_ticket_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Users insert messages on own tickets" ON support_ticket_messages
  FOR INSERT WITH CHECK (
    author_id = auth.uid()
    AND is_staff = false
    AND EXISTS (
      SELECT 1 FROM support_tickets t
      WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins manage support messages" ON support_ticket_messages
  FOR ALL USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON support_ticket_messages FROM anon;
GRANT SELECT, INSERT ON support_ticket_messages TO authenticated;
GRANT ALL ON support_ticket_messages TO service_role;

CREATE OR REPLACE FUNCTION public.append_support_ticket_message(
  p_ticket_id UUID,
  p_body TEXT,
  p_as_staff BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
      '/broker/settings',
      false
    );
  END IF;

  RETURN v_msg_id;
END;
$$;

REVOKE ALL ON FUNCTION public.append_support_ticket_message(UUID, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.append_support_ticket_message(UUID, TEXT, BOOLEAN) TO authenticated;