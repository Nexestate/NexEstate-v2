-- WP-D Wave 2 — notification event infrastructure (HELD — do not apply to production).
-- Target when approved: NexEstate Supabase ynpdtbgmbunntckqmcaf only.
-- Reuses `notifications` + Realtime; no parallel notification store.

-- ─── Extend notifications (nullable / backward compatible) ─────────────────────

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS event_type text,
  ADD COLUMN IF NOT EXISTS dedupe_key text,
  ADD COLUMN IF NOT EXISTS entity_type text,
  ADD COLUMN IF NOT EXISTS entity_id uuid,
  ADD COLUMN IF NOT EXISTS severity_kind text,
  ADD COLUMN IF NOT EXISTS technical_detail text,
  ADD COLUMN IF NOT EXISTS agency_profile_id uuid REFERENCES public.agency_public_profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedupe
  ON public.notifications (user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_event_type
  ON public.notifications (event_type)
  WHERE event_type IS NOT NULL;

-- ─── Per-user in-app preferences (server SOT; replaces localStorage gradually) ─

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform_alerts boolean NOT NULL DEFAULT true,
  inquiry_alerts boolean NOT NULL DEFAULT true,
  support_alerts boolean NOT NULL DEFAULT true,
  lease_alerts boolean NOT NULL DEFAULT true,
  payment_alerts boolean NOT NULL DEFAULT true,
  maintenance_alerts boolean NOT NULL DEFAULT true,
  system_alerts boolean NOT NULL DEFAULT true,
  push_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_preferences_select_own ON public.notification_preferences;
DROP POLICY IF EXISTS notification_preferences_update_own ON public.notification_preferences;

CREATE POLICY notification_preferences_select_own
  ON public.notification_preferences FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY notification_preferences_update_own
  ON public.notification_preferences FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ─── Emit audit (append-only; no PII beyond user ids) ───────────────────────

CREATE TABLE IF NOT EXISTS public.notification_emit_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL,
  event_type text NOT NULL,
  source text,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  outcome text NOT NULL CHECK (outcome IN ('inserted', 'deduped', 'rejected')),
  reason text,
  entity_type text,
  entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_emit_audit_created
  ON public.notification_emit_audit (created_at DESC);

ALTER TABLE public.notification_emit_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_emit_audit_admin_read ON public.notification_emit_audit;

CREATE POLICY notification_emit_audit_admin_read
  ON public.notification_emit_audit FOR SELECT
  USING (public.is_admin());

-- ─── Tighten notifications RLS (users only touch own rows) ───────────────────

DROP POLICY IF EXISTS "Admins full access notifications" ON public.notifications;

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- INSERT/DELETE only via SECURITY DEFINER emitters (revoke direct client insert).

-- ─── Emitter: dedupe + audit + tenant metadata ──────────────────────────────

CREATE OR REPLACE FUNCTION public.emit_platform_notification(
  p_recipient_user_id uuid,
  p_source text,
  p_event_type text,
  p_title text,
  p_message text,
  p_severity text DEFAULT 'info',
  p_severity_kind text DEFAULT 'operational',
  p_entity_type text DEFAULT NULL,
  p_entity_id uuid DEFAULT NULL,
  p_link text DEFAULT NULL,
  p_technical_detail text DEFAULT NULL,
  p_agency_profile_id uuid DEFAULT NULL,
  p_dedupe_key text DEFAULT NULL,
  p_legacy_type text DEFAULT 'system'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dedupe text;
  v_id uuid;
BEGIN
  v_dedupe := COALESCE(
    NULLIF(trim(p_dedupe_key), ''),
    concat_ws(':', p_source, p_event_type, p_entity_type, p_entity_id::text)
  );

  INSERT INTO public.notifications (
    user_id, type, title, message, severity, link, is_read,
    source, event_type, dedupe_key, entity_type, entity_id,
    severity_kind, technical_detail, agency_profile_id
  )
  VALUES (
    p_recipient_user_id, p_legacy_type, p_title, p_message, p_severity, p_link, false,
    p_source, p_event_type, v_dedupe, p_entity_type, p_entity_id,
    p_severity_kind, p_technical_detail, p_agency_profile_id
  )
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    INSERT INTO public.notification_emit_audit (
      dedupe_key, event_type, source, recipient_user_id, outcome, entity_type, entity_id
    ) VALUES (
      v_dedupe, p_event_type, p_source, p_recipient_user_id, 'inserted', p_entity_type, p_entity_id
    );
    RETURN v_id;
  END IF;

  INSERT INTO public.notification_emit_audit (
    dedupe_key, event_type, source, recipient_user_id, outcome, reason, entity_type, entity_id
  ) VALUES (
    v_dedupe, p_event_type, p_source, p_recipient_user_id, 'deduped', 'unique_violation',
    p_entity_type, p_entity_id
  );
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.emit_platform_notification(
  uuid, text, text, text, text, text, text, text, uuid, text, text, uuid, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.emit_platform_notification(
  uuid, text, text, text, text, text, text, text, uuid, text, text, uuid, text, text
) TO service_role;