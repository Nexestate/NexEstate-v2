-- Client-safe view: never expose raw API credentials to the browser.

CREATE OR REPLACE VIEW public.business_integration_connections_public AS
SELECT
  id,
  manager_id,
  provider_slug,
  label,
  status,
  last_tested_at,
  last_error,
  created_at,
  updated_at
FROM public.business_integration_connections;

GRANT SELECT ON public.business_integration_connections_public TO authenticated;

COMMENT ON VIEW public.business_integration_connections_public IS
  'Integration status for UI; credentials only via Edge Functions (service role).';