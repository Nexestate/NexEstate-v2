-- DRAFT — secure tenant card sharing (local only). Target prod ynpdtbgmbunntckqmcaf requires explicit owner approval.
-- Only a SHA-256 hash of the token is stored. Snapshot is built server-side from an allowlist of sections;
-- ID numbers, bank details and documents are never included.

CREATE TABLE IF NOT EXISTS tenant_card_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  sections text[] NOT NULL,
  snapshot jsonb NOT NULL,
  recipient_email text,
  recipient_user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  view_count int NOT NULL DEFAULT 0,
  max_views int NOT NULL DEFAULT 50 CHECK (max_views BETWEEN 1 AND 500),
  last_viewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sections <@ ARRAY['profile', 'contact', 'units', 'leases_summary', 'financial_summary', 'notes']::text[]),
  CHECK (cardinality(sections) > 0)
);

CREATE TABLE IF NOT EXISTS tenant_card_share_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  share_id uuid NOT NULL REFERENCES tenant_card_shares(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('created', 'viewed', 'revoked', 'denied')),
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_card_shares_tenant_idx ON tenant_card_shares(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tenant_card_share_events_share_idx ON tenant_card_share_events(share_id, created_at DESC);

ALTER TABLE tenant_card_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_card_share_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_card_shares_owner_read ON tenant_card_shares;
DROP POLICY IF EXISTS tenant_card_share_events_owner_read ON tenant_card_share_events;

CREATE POLICY tenant_card_shares_owner_read ON tenant_card_shares
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin());

CREATE POLICY tenant_card_share_events_owner_read ON tenant_card_share_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM tenant_card_shares s WHERE s.id = share_id AND (s.created_by = auth.uid() OR public.is_admin())));

REVOKE ALL ON tenant_card_shares FROM anon;
REVOKE ALL ON tenant_card_share_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON tenant_card_shares FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON tenant_card_share_events FROM authenticated;
-- token_hash / snapshot are not needed by the UI list; keep them out of client reads.
REVOKE SELECT ON tenant_card_shares FROM authenticated;
GRANT SELECT (id, tenant_id, created_by, sections, recipient_email, recipient_user_id, expires_at, revoked_at,
  view_count, max_views, last_viewed_at, created_at) ON tenant_card_shares TO authenticated;

CREATE OR REPLACE FUNCTION public.build_tenant_card_snapshot(p_tenant_id uuid, p_sections text[])
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t tenants%ROWTYPE;
  v jsonb;
BEGIN
  SELECT * INTO t FROM tenants WHERE id = p_tenant_id;
  v := jsonb_build_object(
    'display_name', CASE WHEN t.tenant_type::text = 'company' AND coalesce(t.company_name, '') <> '' THEN t.company_name ELSE t.full_name END,
    'generated_at', now()
  );
  IF 'profile' = ANY (p_sections) THEN
    v := v || jsonb_build_object('profile', jsonb_build_object(
      'tenant_type', t.tenant_type, 'status', t.status, 'company_name', t.company_name, 'contact_name', t.contact_name));
  END IF;
  IF 'contact' = ANY (p_sections) THEN
    v := v || jsonb_build_object('contact', jsonb_build_object(
      'phone', coalesce(t.mobile, t.phone), 'email', t.email, 'city', t.city));
  END IF;
  IF 'units' = ANY (p_sections) THEN
    v := v || jsonb_build_object('units', coalesce((
      SELECT jsonb_agg(jsonb_build_object('property', p.title, 'address', p.address, 'city', p.city, 'unit', u.unit_number) ORDER BY p.title)
      FROM leases l JOIN properties p ON p.id = l.property_id LEFT JOIN property_units u ON u.id = l.unit_id
      WHERE l.tenant_id = p_tenant_id AND l.is_active), '[]'::jsonb));
  END IF;
  IF 'leases_summary' = ANY (p_sections) THEN
    v := v || jsonb_build_object('leases_summary', coalesce((
      SELECT jsonb_agg(jsonb_build_object('start_date', l.start_date, 'end_date', l.end_date, 'is_active', l.is_active) ORDER BY l.start_date DESC)
      FROM leases l WHERE l.tenant_id = p_tenant_id), '[]'::jsonb));
  END IF;
  IF 'financial_summary' = ANY (p_sections) THEN
    v := v || jsonb_build_object('financial_summary', (
      SELECT jsonb_build_object(
        'monthly_rent_total', coalesce(sum(l.monthly_rent) FILTER (WHERE l.is_active), 0),
        'active_leases', count(*) FILTER (WHERE l.is_active),
        'overdue_count', (SELECT count(*) FROM lease_payments lp JOIN leases l2 ON l2.id = lp.lease_id
                          WHERE l2.tenant_id = p_tenant_id AND lp.payment_status = 'overdue'),
        'overdue_amount', (SELECT coalesce(sum(lp.amount), 0) FROM lease_payments lp JOIN leases l2 ON l2.id = lp.lease_id
                           WHERE l2.tenant_id = p_tenant_id AND lp.payment_status = 'overdue'))
      FROM leases l WHERE l.tenant_id = p_tenant_id));
  END IF;
  IF 'notes' = ANY (p_sections) THEN
    v := v || jsonb_build_object('notes', t.notes);
  END IF;
  RETURN v;
END;
$$;

REVOKE ALL ON FUNCTION public.build_tenant_card_snapshot(uuid, text[]) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_tenant_card_share(
  p_tenant_id uuid,
  p_sections text[],
  p_expires_in_days int DEFAULT 7,
  p_recipient_email text DEFAULT NULL
)
RETURNS TABLE (share_id uuid, token text, expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text;
  v_recipient uuid;
  v_sections text[];
  v_id uuid;
  v_exp timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = p_tenant_id AND (t.manager_id = v_uid OR public.is_admin())) THEN
    RAISE EXCEPTION 'tenant_not_permitted' USING ERRCODE = 'P0001';
  END IF;
  SELECT array_agg(DISTINCT s) INTO v_sections FROM unnest(p_sections) s;
  IF v_sections IS NULL OR NOT v_sections <@ ARRAY['profile', 'contact', 'units', 'leases_summary', 'financial_summary', 'notes'] THEN
    RAISE EXCEPTION 'invalid_sections' USING ERRCODE = 'P0001';
  END IF;
  IF p_expires_in_days IS NULL OR p_expires_in_days < 1 OR p_expires_in_days > 30 THEN
    RAISE EXCEPTION 'invalid_expiry' USING ERRCODE = 'P0001';
  END IF;
  IF (SELECT count(*) FROM tenant_card_shares s WHERE s.created_by = v_uid AND s.created_at > now() - interval '1 hour') >= 30 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  IF nullif(trim(p_recipient_email), '') IS NOT NULL THEN
    SELECT id INTO v_recipient FROM profiles WHERE lower(email) = lower(trim(p_recipient_email));
    IF v_recipient IS NULL THEN
      RAISE EXCEPTION 'recipient_not_registered' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_token := encode(gen_random_bytes(32), 'hex');
  v_exp := now() + make_interval(days => p_expires_in_days);

  INSERT INTO tenant_card_shares (tenant_id, created_by, token_hash, sections, snapshot, recipient_email, recipient_user_id, expires_at)
  VALUES (p_tenant_id, v_uid, encode(digest(v_token, 'sha256'), 'hex'), v_sections,
          public.build_tenant_card_snapshot(p_tenant_id, v_sections),
          lower(nullif(trim(p_recipient_email), '')), v_recipient, v_exp)
  RETURNING id INTO v_id;

  INSERT INTO tenant_card_share_events (share_id, event, actor_id) VALUES (v_id, 'created', v_uid);

  RETURN QUERY SELECT v_id, v_token, v_exp;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_tenant_card_share(p_share_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE tenant_card_shares SET revoked_at = now()
  WHERE id = p_share_id AND revoked_at IS NULL AND (created_by = auth.uid() OR public.is_admin());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'share_not_found' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO tenant_card_share_events (share_id, event, actor_id) VALUES (p_share_id, 'revoked', auth.uid());
END;
$$;

-- Public resolver: same generic error for unknown / expired / revoked so tokens cannot be probed.
CREATE OR REPLACE FUNCTION public.get_shared_tenant_card(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  s tenant_card_shares%ROWTYPE;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'share_unavailable' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO s FROM tenant_card_shares WHERE token_hash = encode(digest(p_token, 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND OR s.revoked_at IS NOT NULL OR s.expires_at <= now() OR s.view_count >= s.max_views THEN
    RAISE EXCEPTION 'share_unavailable' USING ERRCODE = 'P0001';
  END IF;
  IF s.recipient_user_id IS NOT NULL AND auth.uid() IS DISTINCT FROM s.recipient_user_id AND auth.uid() IS DISTINCT FROM s.created_by THEN
    INSERT INTO tenant_card_share_events (share_id, event, actor_id) VALUES (s.id, 'denied', auth.uid());
    RAISE EXCEPTION 'share_requires_recipient_login' USING ERRCODE = 'P0001';
  END IF;
  UPDATE tenant_card_shares SET view_count = view_count + 1, last_viewed_at = now() WHERE id = s.id;
  INSERT INTO tenant_card_share_events (share_id, event, actor_id) VALUES (s.id, 'viewed', auth.uid());
  RETURN s.snapshot || jsonb_build_object('sections', to_jsonb(s.sections), 'expires_at', s.expires_at);
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_card_share(uuid, text[], int, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.revoke_tenant_card_share(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.get_shared_tenant_card(text) FROM public;
GRANT EXECUTE ON FUNCTION public.create_tenant_card_share(uuid, text[], int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_tenant_card_share(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_shared_tenant_card(text) TO anon, authenticated;

-- Rollback (manual):
-- DROP FUNCTION IF EXISTS public.get_shared_tenant_card(text), public.revoke_tenant_card_share(uuid),
--   public.create_tenant_card_share(uuid, text[], int, text), public.build_tenant_card_snapshot(uuid, text[]);
-- DROP TABLE IF EXISTS tenant_card_share_events; DROP TABLE IF EXISTS tenant_card_shares;
