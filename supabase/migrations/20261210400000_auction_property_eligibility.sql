-- Phase 9: מכרזים — נכס חייב מודעת שיווק מפורסמת של אותו מתווך
CREATE OR REPLACE FUNCTION public.validate_auction_property_eligibility()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.property_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.properties p
      WHERE p.id = NEW.property_id
        AND p.broker_id = NEW.creator_id
        AND p.featured = true
        AND p.status IN ('for_sale', 'for_rent')
        AND p.visibility IN ('public', 'auction')
    ) THEN
      RAISE EXCEPTION 'property_not_eligible_for_auction' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.status IN ('active', 'scheduled') AND NEW.property_id IS NULL THEN
    RAISE EXCEPTION 'auction_requires_property' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auctions_validate_property ON public.auctions;
CREATE TRIGGER auctions_validate_property
  BEFORE INSERT OR UPDATE ON public.auctions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_auction_property_eligibility();