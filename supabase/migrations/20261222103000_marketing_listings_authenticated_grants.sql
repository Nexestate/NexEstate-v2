-- Target: ynpdtbgmbunntckqmcaf (NexEstate production)
-- Production apply: prefer `node scripts/production-apply-sql.mjs 20261222103000 <this-file>` (not blanket db push).
-- Root cause: authenticated role had RLS policies but no table GRANTs on marketing_listings
-- → PostgREST error "permission denied for table marketing_listings" (42501) before RLS.

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_listings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_listing_images TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.marketing_listing_videos TO authenticated;
GRANT SELECT, INSERT ON TABLE public.marketing_listing_events TO authenticated;

-- Public reads remain via security_invoker views / RPCs only (not direct table grants to anon).