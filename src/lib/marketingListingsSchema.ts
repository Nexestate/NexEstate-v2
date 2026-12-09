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
  paused_at?: string | null;
  removed_at?: string | null;
  updated_at?: string | null;
};

export type MarketingListingImageRow = {
  id: string;
  listing_id: string;
  storage_path: string;
  sort_order: number;
};

/** Row shape of `public_marketing_listings` view — no property/owner/management linkage. */
export type PublicMarketingListingRow = {
  id: string;
  listing_type: MarketingListingType;
  title: string;
  description: string | null;
  city: string | null;
  address: string | null;
  area_sqm: number | null;
  floor: number | null;
  asking_price: number | null;
  vat_mode: 'including' | 'excluding' | 'exempt' | null;
  available_from: string | null;
  cover_image_path: string | null;
  published_at: string | null;
};

export const MARKETING_LISTING_IMAGES_BUCKET = 'marketing-listing-images';

/** False in production until migration is applied and feature flag enabled. */
export function isMarketingListingsDbEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_MARKETING_LISTINGS_DB === 'true';
}