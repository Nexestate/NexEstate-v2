-- PR #5: Minimal public signing read + lock down full-row RPC (staging first; NOT production until approved).

CREATE OR REPLACE FUNCTION public.get_signing_link_public_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  token text,
  status signing_status,
  expires_at timestamptz,
  client_name text,
  agreement_type text,
  show_address_before_signing boolean,
  property_description text,
  property_address text,
  exact_address text,
  commission_percent numeric,
  valid_days integer,
  signed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sl.id,
    sl.token,
    sl.status,
    sl.expires_at,
    sl.client_name,
    sl.agreement_type,
    sl.show_address_before_signing,
    sl.property_description,
  CASE
    WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.property_address
    ELSE NULL
  END AS property_address,
  CASE
    WHEN sl.status = 'signed' OR sl.show_address_before_signing THEN sl.exact_address
    ELSE NULL
  END AS exact_address,
    sl.commission_percent,
    sl.valid_days,
    sl.signed_at
  FROM public.signing_links sl
  WHERE sl.token = p_token
    AND (sl.expires_at IS NULL OR sl.expires_at > NOW())
    AND sl.status <> 'expired';
$$;

REVOKE EXECUTE ON FUNCTION public.get_signing_link_by_token(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_signing_link_public_by_token(text) TO anon, authenticated;