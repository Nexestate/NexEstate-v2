-- Public marketing/contact inquiries (admin-only visibility). Local + future approved prod.

CREATE TABLE IF NOT EXISTS public.public_site_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_type text NOT NULL CHECK (
    inquiry_type IN ('general', 'broker', 'agency', 'property_management', 'demo', 'partnership')
  ),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  subject text NOT NULL,
  message text,
  source_path text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_public_site_inquiries_created ON public.public_site_inquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_public_site_inquiries_email ON public.public_site_inquiries (lower(email), created_at DESC);

ALTER TABLE public.public_site_inquiries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.public_site_inquiries FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_public_site_inquiry(
  p_inquiry_type text,
  p_full_name text,
  p_email text,
  p_phone text DEFAULT NULL,
  p_subject text DEFAULT NULL,
  p_message text DEFAULT NULL,
  p_source_path text DEFAULT '/',
  p_website_trap text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name text := trim(coalesce(p_full_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_subject text := trim(coalesce(p_subject, ''));
  v_msg text := left(trim(coalesce(p_message, '')), 4000);
  v_path text := left(trim(coalesce(p_source_path, '/')), 500);
  v_recent int;
  v_dup uuid;
  v_id uuid;
BEGIN
  IF coalesce(trim(p_website_trap), '') <> '' THEN
    RAISE EXCEPTION 'spam_detected' USING ERRCODE = 'P0001';
  END IF;
  IF p_inquiry_type NOT IN ('general', 'broker', 'agency', 'property_management', 'demo', 'partnership') THEN
    RAISE EXCEPTION 'invalid_type' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'invalid_name' USING ERRCODE = 'P0001';
  END IF;
  IF v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(v_email) > 254 THEN
    RAISE EXCEPTION 'invalid_email' USING ERRCODE = 'P0001';
  END IF;
  IF v_phone <> '' AND (length(v_phone) < 9 OR length(v_phone) > 15) THEN
    RAISE EXCEPTION 'invalid_phone' USING ERRCODE = 'P0001';
  END IF;
  IF length(v_subject) < 2 OR length(v_subject) > 200 THEN
    RAISE EXCEPTION 'invalid_subject' USING ERRCODE = 'P0001';
  END IF;

  SELECT id INTO v_dup FROM public_site_inquiries
  WHERE lower(email) = v_email
    AND inquiry_type = p_inquiry_type
    AND subject = v_subject
    AND created_at > now() - interval '24 hours'
  ORDER BY created_at DESC
  LIMIT 1;
  IF v_dup IS NOT NULL THEN
    RETURN v_dup;
  END IF;

  SELECT count(*) INTO v_recent FROM public_site_inquiries
  WHERE lower(email) = v_email AND created_at > now() - interval '1 hour';
  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public_site_inquiries (inquiry_type, full_name, email, phone, subject, message, source_path)
  VALUES (
    p_inquiry_type,
    v_name,
    v_email,
    nullif(v_phone, ''),
    v_subject,
    nullif(v_msg, ''),
    v_path
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_site_inquiry(text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_site_inquiry(text, text, text, text, text, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_public_site_inquiries(p_limit int DEFAULT 200)
RETURNS SETOF public.public_site_inquiries
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  RETURN QUERY
  SELECT *
  FROM public_site_inquiries
  ORDER BY created_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 200), 500));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_public_site_inquiries(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_public_site_inquiries(int) TO authenticated;