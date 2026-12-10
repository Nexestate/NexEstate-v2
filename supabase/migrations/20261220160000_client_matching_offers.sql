-- Wave C: CRM client ↔ published marketing listing offers + structured preferences
-- Target prod: ynpdtbgmbunntckqmcaf (apply via focused migration deploy)

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS matching_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.clients.matching_preferences IS
  'Structured search prefs: deal type, regions, neighborhoods, amenities, commercial reqs (schema v1).';

CREATE TABLE IF NOT EXISTS public.client_listing_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.marketing_listings(id) ON DELETE CASCADE,
  broker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered', 'dismissed')),
  note text,
  offered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_listing_offers_unique UNIQUE (client_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_client_listing_offers_client
  ON public.client_listing_offers(client_id);
CREATE INDEX IF NOT EXISTS idx_client_listing_offers_broker
  ON public.client_listing_offers(broker_id);
CREATE INDEX IF NOT EXISTS idx_client_listing_offers_listing
  ON public.client_listing_offers(listing_id);

ALTER TABLE public.client_listing_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS client_listing_offers_broker_rw ON public.client_listing_offers;
CREATE POLICY client_listing_offers_broker_rw ON public.client_listing_offers
  FOR ALL TO authenticated
  USING (broker_id = (SELECT auth.uid()))
  WITH CHECK (
    broker_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = client_id AND c.broker_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS client_listing_offers_admin ON public.client_listing_offers;
CREATE POLICY client_listing_offers_admin ON public.client_listing_offers
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());