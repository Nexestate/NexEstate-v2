import type { MarketingListingRow } from './marketingListingsSchema';

/** Public-safe card — no tenant/lease/financial management fields. */
export type PublicMarketingListing = {
  id: string;
  title: string;
  description: string | null;
  city: string | null;
  address: string | null;
  areaSqm: number | null;
  askingPrice: number | null;
  listingType: MarketingListingRow['listing_type'];
  availableFrom: string | null;
  coverImagePath: string | null;
  propertyId: string;
  unitId: string | null;
};

export function toPublicMarketingListing(row: MarketingListingRow): PublicMarketingListing {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    city: row.marketing_city,
    address: row.marketing_address,
    areaSqm: row.marketing_area_sqm,
    askingPrice: row.asking_price,
    listingType: row.listing_type,
    availableFrom: row.available_from,
    coverImagePath: row.cover_image_path,
    propertyId: row.property_id,
    unitId: row.unit_id,
  };
}

export function filterPublishedPublicListings(rows: MarketingListingRow[]): PublicMarketingListing[] {
  return rows
    .filter((r) => r.lifecycle_status === 'published')
    .map(toPublicMarketingListing);
}