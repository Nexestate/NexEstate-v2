/** Types aligned with DRAFT PR #28 migration — not wired to prod until approved. */

export type MarketingListingType = 'sale' | 'rent';

export type MarketingListingLifecycle =
  | 'draft'
  | 'ready'
  | 'published'
  | 'paused'
  | 'removed'
  | 'sold'
  | 'rented';

export type MarketingListingRow = {
  id: string;
  property_id: string;
  unit_id: string | null;
  listing_type: MarketingListingType;
  lifecycle_status: MarketingListingLifecycle;
  title: string;
  description: string | null;
  marketing_city: string | null;
  marketing_address: string | null;
  marketing_area_sqm: number | null;
  marketing_floor: number | null;
  asking_price: number | null;
  vat_mode: 'including' | 'excluding' | 'exempt' | null;
  available_from: string | null;
  contact_profile_id: string | null;
  cover_image_path: string | null;
  published_at: string | null;
};

/** False in production until migration is applied and feature flag enabled. */
export function isMarketingListingsDbEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_MARKETING_LISTINGS_DB === 'true';
}