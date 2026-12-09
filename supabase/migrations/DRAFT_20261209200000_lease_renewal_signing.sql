-- DRAFT — lease renewal: authorization fix, full terms copy, signing flow (local only).
-- Applies after 20261207120000_lease_renewal_rpc_prep.sql. Target prod ynpdtbgmbunntckqmcaf requires explicit approval.
-- The previous lease is never edited except `is_active=false` when the renewal becomes active.
-- Signatures / signed documents are never copied to the new lease.

ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS requires_signature boolean NOT NULL DEFAULT false;

ALTER TABLE public.signing_links
  ADD COLUMN IF NOT EXISTS lease_id uuid REFERENCES public.leases (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS signing_links_lease_id_idx ON public.signing_links (lease_id);

CREATE OR REPLACE FUNCTION public.can_manage_lease(p_lease_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leases l
    WHERE l.id = p_lease_id
      AND (l.manager_id = auth.uid() OR public.owns_property(l.property_id) OR public.is_admin())
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_lease(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_lease(uuid) TO authenticated;

-- Activation of one lease (used by the scheduler and by the signing trigger).
CREATE OR REPLACE FUNCTION public.activate_lease_if_due(p_lease_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v public.leases%ROWTYPE;
BEGIN
  SELECT * INTO v FROM public.leases WHERE id = p_lease_id FOR UPDATE;
  IF NOT FOUND OR v.is_active OR v.start_date > current_date OR v.end_date < current_date THEN
    RETURN false;
  END IF;
  IF v.requires_signature AND v.agreement_signed_at IS NULL THEN
    RETURN false;
  END IF;
  IF v.unit_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.leases o
    WHERE o.unit_id = v.unit_id AND o.is_active AND o.id <> v.id
      AND (v.renewal_of_lease_id IS NULL OR o.id <> v.renewal_of_lease_id)
  ) THEN
    RETURN false;
  END IF;
  UPDATE public.leases SET is_active = true, updated_at = now() WHERE id = v.id;
  IF v.renewal_of_lease_id IS NOT NULL THEN
    UPDATE public.leases SET is_active = false, updated_at = now()
    WHERE id = v.renewal_of_lease_id AND is_active;
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_lease_if_due(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.activate_due_scheduled_leases()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  n integer := 0;
BEGIN
  FOR v_id IN
    SELECT l.id FROM public.leases l
    WHERE NOT l.is_active
      AND l.renewal_of_lease_id IS NOT NULL
      AND l.start_date <= current_date AND l.end_date >= current_date
      AND (NOT l.requires_signature OR l.agreement_signed_at IS NOT NULL)
    ORDER BY l.start_date
  LOOP
    IF public.activate_lease_if_due(v_id) THEN
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_due_scheduled_leases() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_due_scheduled_leases() TO service_role;

DROP FUNCTION IF EXISTS public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric);

CREATE OR REPLACE FUNCTION public.renew_lease_atomic(
  p_previous_lease_id uuid,
  p_start_date date,
  p_end_date date,
  p_monthly_rent numeric,
  p_close_previous boolean DEFAULT true,
  p_include_vat boolean DEFAULT NULL,
  p_vat_rate numeric DEFAULT NULL,
  p_require_signature boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev public.leases%ROWTYPE;
  v_new_id uuid;
  v_active boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_prev FROM public.leases WHERE id = p_previous_lease_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previous lease not found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.can_manage_lease(p_previous_lease_id) THEN
    RAISE EXCEPTION 'lease_not_permitted' USING ERRCODE = 'P0001';
  END IF;
  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'invalid date range' USING ERRCODE = 'P0001';
  END IF;
  IF p_monthly_rent IS NULL OR p_monthly_rent <= 0 THEN
    RAISE EXCEPTION 'invalid_rent' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.leases r WHERE r.renewal_of_lease_id = p_previous_lease_id AND r.terminated_date IS NULL) THEN
    RAISE EXCEPTION 'lease_already_renewed' USING ERRCODE = 'P0001';
  END IF;

  v_active := p_start_date <= current_date AND NOT coalesce(p_require_signature, false);

  IF v_prev.unit_id IS NOT NULL AND v_active AND EXISTS (
    SELECT 1 FROM public.leases o
    WHERE o.unit_id = v_prev.unit_id AND o.is_active AND o.id <> p_previous_lease_id
  ) THEN
    RAISE EXCEPTION 'active lease conflict on unit' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.leases (
    manager_id, property_id, unit_id, tenant_id,
    start_date, end_date, monthly_rent, include_vat, vat_rate,
    deposit, deposit_months, payment_day, payment_frequency, payment_method, check_amount,
    index_linked, index_base, rent_increase_type, rent_increase_value, rent_increase_frequency,
    prepayment_discount_type, prepayment_discount_value,
    security_deposit_type, security_deposit_amount, security_deposit_details,
    security_check_amount, security_check_details,
    unit_marking, equipment_included, special_terms, notice_period_days,
    is_active, renewal_of_lease_id, requires_signature
  )
  VALUES (
    v_prev.manager_id, v_prev.property_id, v_prev.unit_id, v_prev.tenant_id,
    p_start_date, p_end_date, p_monthly_rent,
    coalesce(p_include_vat, v_prev.include_vat),
    CASE WHEN coalesce(p_include_vat, v_prev.include_vat) THEN coalesce(p_vat_rate, v_prev.vat_rate) END,
    v_prev.deposit, v_prev.deposit_months, v_prev.payment_day, v_prev.payment_frequency, v_prev.payment_method, v_prev.check_amount,
    v_prev.index_linked, v_prev.index_base, v_prev.rent_increase_type, v_prev.rent_increase_value, v_prev.rent_increase_frequency,
    v_prev.prepayment_discount_type, v_prev.prepayment_discount_value,
    v_prev.security_deposit_type, v_prev.security_deposit_amount, v_prev.security_deposit_details,
    v_prev.security_check_amount, v_prev.security_check_details,
    v_prev.unit_marking, v_prev.equipment_included, v_prev.special_terms, v_prev.notice_period_days,
    v_active, p_previous_lease_id, coalesce(p_require_signature, false)
  )
  RETURNING id INTO v_new_id;

  IF v_active AND coalesce(p_close_previous, true) THEN
    UPDATE public.leases SET is_active = false, updated_at = now() WHERE id = p_previous_lease_id;
  END IF;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric, boolean) TO authenticated;

-- Creates (or returns the open) signing link for a renewal lease awaiting signature.
CREATE OR REPLACE FUNCTION public.create_lease_renewal_signing_link(p_lease_id uuid, p_valid_days int DEFAULT 14)
RETURNS TABLE (link_id uuid, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  l public.leases%ROWTYPE;
  t public.tenants%ROWTYPE;
  p public.properties%ROWTYPE;
  v_unit text;
  v_existing public.signing_links%ROWTYPE;
  v_token text;
  v_id uuid;
  v_text text;
BEGIN
  IF NOT public.can_manage_lease(p_lease_id) THEN
    RAISE EXCEPTION 'lease_not_permitted' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO l FROM public.leases WHERE id = p_lease_id;
  IF l.renewal_of_lease_id IS NULL OR NOT l.requires_signature THEN
    RAISE EXCEPTION 'lease_not_awaiting_signature' USING ERRCODE = 'P0001';
  END IF;
  IF l.agreement_signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'lease_already_signed' USING ERRCODE = 'P0001';
  END IF;
  IF p_valid_days IS NULL OR p_valid_days < 1 OR p_valid_days > 60 THEN
    RAISE EXCEPTION 'invalid_valid_days' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_existing FROM public.signing_links s
  WHERE s.lease_id = p_lease_id AND s.status IN ('pending', 'sent') AND (s.expires_at IS NULL OR s.expires_at > now())
  ORDER BY s.created_at DESC LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT v_existing.id, v_existing.token;
    RETURN;
  END IF;

  SELECT * INTO t FROM public.tenants WHERE id = l.tenant_id;
  SELECT * INTO p FROM public.properties WHERE id = l.property_id;
  SELECT unit_number INTO v_unit FROM public.property_units WHERE id = l.unit_id;

  v_text := format(
    E'הסכם חידוש שכירות\nנכס: %s%s\nתקופה: %s – %s\nשכר דירה חודשי: ₪%s%s\nיום תשלום: %s\nאמצעי תשלום: %s\nתנאים מיוחדים: %s',
    coalesce(p.title, ''), CASE WHEN v_unit IS NOT NULL THEN ' · יחידה ' || v_unit ELSE '' END,
    to_char(l.start_date, 'DD/MM/YYYY'), to_char(l.end_date, 'DD/MM/YYYY'),
    to_char(l.monthly_rent, 'FM999,999,990.00'),
    CASE WHEN l.include_vat THEN ' + מע״מ' ELSE '' END,
    coalesce(l.payment_day::text, '—'), coalesce(l.payment_method, '—'), coalesce(l.special_terms, '—')
  );

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.signing_links (
    token, broker_id, client_name, client_phone, client_email, deal_type, agreement_type,
    property_id, property_description, property_address, show_address_before_signing,
    price, valid_days, expires_at, status, custom_agreement_text, lease_id
  ) VALUES (
    v_token, auth.uid(),
    coalesce(nullif(t.contact_name, ''), t.full_name), coalesce(t.mobile, t.phone, ''), coalesce(t.email, ''),
    'rent', 'lease_renewal',
    l.property_id, p.title, p.address, true,
    l.monthly_rent, p_valid_days, now() + make_interval(days => p_valid_days), 'pending', v_text, p_lease_id
  ) RETURNING id INTO v_id;

  RETURN QUERY SELECT v_id, v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.create_lease_renewal_signing_link(uuid, int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_lease_renewal_signing_link(uuid, int) TO authenticated;

-- Public: renewal terms text for an open lease_renewal link only (complements the minimal #36 RPC).
CREATE OR REPLACE FUNCTION public.get_lease_renewal_terms_by_token(p_token text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.custom_agreement_text
  FROM public.signing_links s
  WHERE s.token = p_token
    AND s.agreement_type = 'lease_renewal'
    AND s.lease_id IS NOT NULL
    AND s.status IN ('pending', 'sent', 'signed')
    AND (s.status = 'signed' OR s.expires_at IS NULL OR s.expires_at > now());
$$;

REVOKE ALL ON FUNCTION public.get_lease_renewal_terms_by_token(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_lease_renewal_terms_by_token(text) TO anon, authenticated;

-- When a renewal agreement is signed (complete_signing_by_token) or its PDF is generated,
-- record it on the NEW lease and activate it if its period has started.
CREATE OR REPLACE FUNCTION public.signing_links_sync_lease()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.lease_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'signed' AND OLD.status IS DISTINCT FROM 'signed' THEN
    UPDATE public.leases
    SET agreement_signed_at = coalesce(NEW.signed_at, now()),
        signed_date = coalesce(NEW.signed_at, now())::date,
        updated_at = now()
    WHERE id = NEW.lease_id AND agreement_signed_at IS NULL;
    PERFORM public.activate_lease_if_due(NEW.lease_id);
  END IF;
  IF NEW.pdf_url IS NOT NULL AND NEW.pdf_url IS DISTINCT FROM OLD.pdf_url AND NEW.status = 'signed' THEN
    UPDATE public.leases
    SET agreement_document_url = NEW.pdf_url,
        documents = CASE WHEN NEW.pdf_url = ANY (coalesce(documents, '{}')) THEN documents
                         ELSE array_append(coalesce(documents, '{}'), NEW.pdf_url) END,
        updated_at = now()
    WHERE id = NEW.lease_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS signing_links_sync_lease ON public.signing_links;
CREATE TRIGGER signing_links_sync_lease
  AFTER UPDATE OF status, pdf_url ON public.signing_links
  FOR EACH ROW EXECUTE FUNCTION public.signing_links_sync_lease();

-- Rollback (manual):
-- DROP TRIGGER IF EXISTS signing_links_sync_lease ON public.signing_links; DROP FUNCTION IF EXISTS public.signing_links_sync_lease();
-- DROP FUNCTION IF EXISTS public.create_lease_renewal_signing_link(uuid, int), public.activate_lease_if_due(uuid), public.can_manage_lease(uuid);
-- DROP FUNCTION IF EXISTS public.renew_lease_atomic(uuid, date, date, numeric, boolean, boolean, numeric, boolean);
-- then re-apply 20261207120000 for the previous renew_lease_atomic; ALTER TABLE leases DROP COLUMN requires_signature; ALTER TABLE signing_links DROP COLUMN lease_id;
