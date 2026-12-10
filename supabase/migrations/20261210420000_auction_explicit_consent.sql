-- אישור מפורש למכירה/השכרה פומבית במכרז (בנוסף למודעת שיווק)

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS auction_sale_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS auction_rent_consent_at timestamptz;

ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS deal_type text NOT NULL DEFAULT 'sale';

CREATE OR REPLACE FUNCTION public.validate_auction_property_eligibility()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  p public.properties%ROWTYPE;
BEGIN
  IF NEW.property_id IS NOT NULL THEN
    SELECT * INTO p FROM public.properties WHERE id = NEW.property_id;
    IF NOT FOUND OR p.broker_id IS DISTINCT FROM NEW.creator_id THEN
      RAISE EXCEPTION 'property_not_eligible_for_auction' USING ERRCODE = 'check_violation';
    END IF;
    IF p.featured IS NOT TRUE OR p.visibility NOT IN ('public', 'auction') THEN
      RAISE EXCEPTION 'property_not_eligible_for_auction' USING ERRCODE = 'check_violation';
    END IF;
  IF COALESCE(NEW.deal_type, 'sale') = 'sale' THEN
      IF p.status <> 'for_sale' OR p.auction_sale_consent_at IS NULL THEN
        RAISE EXCEPTION 'property_sale_auction_not_consented' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF COALESCE(NEW.deal_type, 'sale') = 'rent' THEN
      IF p.status <> 'for_rent' OR p.auction_rent_consent_at IS NULL THEN
        RAISE EXCEPTION 'property_rent_auction_not_consented' USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_auction_deal_type' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.status IN ('active', 'scheduled') AND NEW.property_id IS NULL THEN
    RAISE EXCEPTION 'auction_requires_property' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;