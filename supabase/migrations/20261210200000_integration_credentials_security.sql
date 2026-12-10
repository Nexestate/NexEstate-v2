-- Lock down integration credentials: column-level deny + audit trail + scoped public view.

ALTER TABLE public.business_integration_connections
  ADD COLUMN IF NOT EXISTS credentials_environment text NOT NULL DEFAULT 'sandbox'
    CHECK (credentials_environment IN ('sandbox', 'production'));

COMMENT ON COLUMN public.business_integration_connections.credentials_encrypted IS
  'AES-GCM envelope (v1) from Edge only — never plaintext API secrets.';

REVOKE ALL ON public.business_integration_connections FROM authenticated;
GRANT SELECT (
  id,
  manager_id,
  provider_slug,
  label,
  status,
  credentials_environment,
  last_tested_at,
  last_error,
  created_at,
  updated_at
) ON public.business_integration_connections TO authenticated;

CREATE TABLE IF NOT EXISTS public.integration_connection_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid REFERENCES public.business_integration_connections(id) ON DELETE SET NULL,
  manager_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_slug text NOT NULL,
  action text NOT NULL CHECK (action IN ('test', 'save', 'disconnect', 'rotate', 'test_failed', 'save_blocked')),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS integration_connection_audit_manager_idx
  ON public.integration_connection_audit (manager_id, created_at DESC);

ALTER TABLE public.integration_connection_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY integration_audit_select_own ON public.integration_connection_audit
  FOR SELECT TO authenticated
  USING (manager_id = auth.uid() OR public.is_admin());

DROP VIEW IF EXISTS public.business_integration_connections_public;

CREATE VIEW public.business_integration_connections_public
WITH (security_invoker = true) AS
SELECT
  id,
  manager_id,
  provider_slug,
  label,
  status,
  credentials_environment,
  last_tested_at,
  last_error,
  created_at,
  updated_at
FROM public.business_integration_connections
WHERE manager_id = auth.uid() OR public.is_admin();

GRANT SELECT ON public.business_integration_connections_public TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.business_integration_connections FROM authenticated;