-- Auction participation terms + gate live activation until bidding infra is production-ready.

ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS participation_terms TEXT;

COMMENT ON COLUMN public.auctions.participation_terms IS 'תנאי השתתפות במכרז (מוצגים למציעים לפני הגשת הצעה)';

CREATE OR REPLACE FUNCTION public.block_live_auction_activation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
    RAISE EXCEPTION 'live_auction_bidding_disabled'
      USING ERRCODE = 'P0001',
            MESSAGE = 'הפעלת מכרז חי אינה זמינה עד להשלמת תשתית הצעות בטוחה.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auctions_block_live_activation ON public.auctions;
CREATE TRIGGER auctions_block_live_activation
  BEFORE INSERT OR UPDATE OF status ON public.auctions
  FOR EACH ROW
  EXECUTE FUNCTION public.block_live_auction_activation();

-- Atomic bid placement (usable when live auctions are enabled server-side).
CREATE OR REPLACE FUNCTION public.place_auction_bid(p_auction_id UUID, p_amount NUMERIC)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.auctions%ROWTYPE;
  min_ok NUMERIC;
  bid_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'auth_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO a FROM public.auctions WHERE id = p_auction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'auction_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF a.status <> 'active' THEN
    RAISE EXCEPTION 'auction_not_active' USING ERRCODE = 'P0001';
  END IF;
  IF now() < a.starts_at OR now() > a.ends_at THEN
    RAISE EXCEPTION 'auction_out_of_window' USING ERRCODE = 'P0001';
  END IF;

  min_ok := COALESCE(a.current_price, a.start_price, 0) + COALESCE(NULLIF(a.min_increment, 0), 1);
  IF p_amount < min_ok THEN
    RAISE EXCEPTION 'bid_too_low' USING ERRCODE = 'P0001',
      MESSAGE = format('ההצעה חייבת להיות לפחות %s', min_ok);
  END IF;

  INSERT INTO public.auction_bids (auction_id, bidder_id, amount)
  VALUES (p_auction_id, auth.uid(), p_amount)
  RETURNING id INTO bid_id;

  UPDATE public.auctions
  SET current_price = p_amount, updated_at = now()
  WHERE id = p_auction_id;

  RETURN bid_id;
END;
$$;

REVOKE ALL ON FUNCTION public.place_auction_bid(UUID, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_auction_bid(UUID, NUMERIC) TO authenticated;