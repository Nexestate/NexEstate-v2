-- Per-manager optional integration credentials (server-only secrets; client sees status only).

CREATE TABLE IF NOT EXISTS public.business_integration_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_slug text NOT NULL,
  label text,
  status text NOT NULL DEFAULT 'disconnected'
    CHECK (status IN ('disconnected', 'connected', 'error')),
  credentials_encrypted jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (manager_id, provider_slug)
);

CREATE INDEX IF NOT EXISTS business_integration_connections_manager_idx
  ON public.business_integration_connections (manager_id);

ALTER TABLE public.business_integration_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY integration_connections_select_own ON public.business_integration_connections
  FOR SELECT TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin());

CREATE POLICY integration_connections_insert_own ON public.business_integration_connections
  FOR INSERT TO authenticated
  WITH CHECK (manager_id = auth.uid() OR public.is_admin());

CREATE POLICY integration_connections_update_own ON public.business_integration_connections
  FOR UPDATE TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin())
  WITH CHECK (manager_id = auth.uid() OR public.is_admin());

CREATE POLICY integration_connections_delete_own ON public.business_integration_connections
  FOR DELETE TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin());

COMMENT ON TABLE public.business_integration_connections IS
  'Optional third-party billing/accounting providers. Credentials stored for Edge/RPC only — never expose raw secrets to the client.';