-- DRAFT — tenant messaging (local only). Target prod ynpdtbgmbunntckqmcaf requires explicit owner approval.
-- Batch + per-recipient history; creation via RPC only (permissions, dedupe, rate limit enforced server-side).
-- Delivery is done by Edge Function `send-tenant-messages`; `in_app` is recorded on the tenant timeline only.

CREATE TABLE IF NOT EXISTS tenant_message_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  property_id uuid REFERENCES properties(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 200),
  template_key text NOT NULL DEFAULT 'custom',
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'partial', 'failed')),
  recipient_count int NOT NULL DEFAULT 0,
  sent_count int NOT NULL DEFAULT 0,
  failed_count int NOT NULL DEFAULT 0,
  skipped_count int NOT NULL DEFAULT 0,
  provider text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (manager_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS tenant_message_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES tenant_message_batches(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  recipient_name text NOT NULL,
  recipient_email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  error text,
  attempts int NOT NULL DEFAULT 0,
  provider_message_id text,
  sent_at timestamptz,
  UNIQUE (batch_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS tenant_message_batches_manager_idx ON tenant_message_batches(manager_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tenant_message_recipients_tenant_idx ON tenant_message_recipients(tenant_id);

ALTER TABLE tenant_message_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_message_recipients ENABLE ROW LEVEL SECURITY;

-- Read-only to the owning manager; writes only via RPC / service role (Edge).
DROP POLICY IF EXISTS tenant_message_batches_owner_read ON tenant_message_batches;
DROP POLICY IF EXISTS tenant_message_recipients_owner_read ON tenant_message_recipients;

CREATE POLICY tenant_message_batches_owner_read ON tenant_message_batches
  FOR SELECT TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin());

CREATE POLICY tenant_message_recipients_owner_read ON tenant_message_recipients
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM tenant_message_batches b
      WHERE b.id = batch_id AND (b.manager_id = auth.uid() OR public.is_admin())
    )
  );

REVOKE INSERT, UPDATE, DELETE ON tenant_message_batches FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON tenant_message_recipients FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_tenant_message_batch(
  p_idempotency_key text,
  p_property_id uuid,
  p_tenant_ids uuid[],
  p_channel text,
  p_template_key text,
  p_subject text,
  p_body text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing uuid;
  v_batch uuid;
  v_ids uuid[];
  v_allowed int;
  v_recent int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;

  SELECT id INTO v_existing FROM tenant_message_batches
  WHERE manager_id = v_uid AND idempotency_key = p_idempotency_key;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT array_agg(DISTINCT t) INTO v_ids FROM unnest(p_tenant_ids) AS t WHERE t IS NOT NULL;
  IF v_ids IS NULL OR array_length(v_ids, 1) = 0 THEN
    RAISE EXCEPTION 'no_recipients' USING ERRCODE = 'P0001';
  END IF;
  IF array_length(v_ids, 1) > 200 THEN
    RAISE EXCEPTION 'too_many_recipients' USING ERRCODE = 'P0001';
  END IF;
  IF p_channel NOT IN ('in_app', 'email') THEN
    RAISE EXCEPTION 'invalid_channel' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_allowed FROM tenants
  WHERE id = ANY (v_ids) AND (manager_id = v_uid OR public.is_admin());
  IF v_allowed <> array_length(v_ids, 1) THEN
    RAISE EXCEPTION 'tenant_not_permitted' USING ERRCODE = 'P0001';
  END IF;

  IF p_property_id IS NOT NULL AND NOT (public.owns_property(p_property_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'property_not_permitted' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_recent FROM tenant_message_batches
  WHERE manager_id = v_uid AND created_at > now() - interval '1 hour';
  IF v_recent >= 20 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO tenant_message_batches (manager_id, property_id, idempotency_key, template_key, channel, subject, body, recipient_count)
  VALUES (v_uid, p_property_id, p_idempotency_key, coalesce(p_template_key, 'custom'), p_channel, p_subject, p_body, array_length(v_ids, 1))
  RETURNING id INTO v_batch;

  INSERT INTO tenant_message_recipients (batch_id, tenant_id, recipient_name, recipient_email, status, error, sent_at)
  SELECT
    v_batch,
    t.id,
    coalesce(nullif(t.contact_name, ''), t.full_name),
    nullif(trim(t.email), ''),
    CASE
      WHEN p_channel = 'in_app' THEN 'sent'
      WHEN nullif(trim(t.email), '') IS NULL THEN 'skipped'
      ELSE 'pending'
    END,
    CASE WHEN p_channel = 'email' AND nullif(trim(t.email), '') IS NULL THEN 'missing_email' END,
    CASE WHEN p_channel = 'in_app' THEN now() END
  FROM tenants t
  WHERE t.id = ANY (v_ids);

  UPDATE tenant_message_batches b SET
    sent_count = (SELECT count(*) FROM tenant_message_recipients r WHERE r.batch_id = b.id AND r.status = 'sent'),
    skipped_count = (SELECT count(*) FROM tenant_message_recipients r WHERE r.batch_id = b.id AND r.status = 'skipped'),
    status = CASE WHEN p_channel = 'in_app' THEN 'sent' ELSE 'queued' END,
    provider = CASE WHEN p_channel = 'in_app' THEN 'in_app' END,
    completed_at = CASE WHEN p_channel = 'in_app' THEN now() END
  WHERE b.id = v_batch;

  RETURN v_batch;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_message_batch(text, uuid, uuid[], text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_message_batch(text, uuid, uuid[], text, text, text, text) TO authenticated;

-- Rollback (manual):
-- DROP FUNCTION IF EXISTS public.create_tenant_message_batch(text, uuid, uuid[], text, text, text, text);
-- DROP TABLE IF EXISTS tenant_message_recipients; DROP TABLE IF EXISTS tenant_message_batches;
