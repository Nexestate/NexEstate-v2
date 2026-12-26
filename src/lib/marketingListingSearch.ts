import { requireSupabase, throwIfError, isDemoMode } from './services/serviceHelpers';
import {
  coerceMarketingAttributes,
  type AmenityKey,
  type MarketingPropertySubtype,
} from './marketingListingAttributes';

export type MarketingSearchFilters = {
  query?: string;
  listingType?: 'sale' | 'rent';
  subtype?: MarketingPropertySubtype;
  minRooms?: number;
  minPrice?: number;
  maxPrice?: number;
  minAreaSqm?: number;
  city?: string;
  region?: string;
  neighborhood?: string;
  /** Amenity keys that must be true on listing (tri-state). */
  requiredAmenities?: string[];
  industrialTruckAccess?: boolean;
  storeDisplayWindow?: boolean;
  condition?: import('./marketingListingAttributes').PropertyCondition;
  excludeId?: string;
};

export type MarketingSearchPage = {
  hits: MarketingSearchHit[];
  hasMore: boolean;
};

export type MarketingSearchHit = {
  id: string;
  title: string;
  city: string | null;
  neighborhood: string | null;
  asking_price: number | null;
  listing_type: 'sale' | 'rent';
  subtype: MarketingPropertySubtype | null;
  rooms: number | null;
  area_sqm: number | null;
};

/** Wave C foundation — filter on structured columns + attributes JSON. */
const SEARCH_BATCH = 40;

function mapHit(row: Record<string, unknown>): MarketingSearchHit {
  const attrs = coerceMarketingAttributes(row.attributes);
  return {
    id: String(row.id),
    title: String(row.title),
    city: (row.city as string) ?? null,
    neighborhood: (row.neighborhood as string) ?? null,
    asking_price: row.asking_price != null ? Number(row.asking_price) : null,
    listing_type: row.listing_type as 'sale' | 'rent',
    subtype: attrs?.subtype ?? null,
    rooms: attrs?.rooms ?? null,
    area_sqm:
      attrs?.builtAreaSqm ??
      (row.area_sqm != null ? Number(row.area_sqm) : null),
  };
}

function hitMatches(hit: MarketingSearchHit, row: Record<string, unknown>, filters: MarketingSearchFilters): boolean {
  if (filters.excludeId && hit.id === filters.excludeId) return false;
  if (filters.subtype && hit.subtype !== filters.subtype) return false;
  if (filters.minRooms && (hit.rooms ?? 0) < filters.minRooms) return false;
  if (filters.minPrice && (hit.asking_price ?? 0) < filters.minPrice) return false;
  if (filters.maxPrice && (hit.asking_price ?? Infinity) > filters.maxPrice) return false;
  if (filters.minAreaSqm && (hit.area_sqm ?? 0) < filters.minAreaSqm) return false;
  if (filters.neighborhood && !hit.neighborhood?.includes(filters.neighborhood)) return false;
  const attrs = coerceMarketingAttributes(row.attributes);
  if (filters.condition && attrs?.condition !== filters.condition) return false;
  if (filters.requiredAmenities?.length) {
    if (!attrs) return false;
    for (const key of filters.requiredAmenities) {
      if (attrs.amenities[key as AmenityKey] !== true) return false;
    }
  }
  if (filters.industrialTruckAccess && attrs?.industrial?.truckAccess !== true) return false;
  if (filters.storeDisplayWindow && attrs?.commercialStore?.displayWindow !== true) return false;
  const query = (filters.query ?? '').trim().toLowerCase();
  if (!query) return true;
  return hit.title.toLowerCase().includes(query) || (hit.city ?? '').toLowerCase().includes(query);
}

export async function searchPublishedMarketingListingsPage(
  filters: MarketingSearchFilters = {},
  offset = 0,
  limit = 24,
): Promise<MarketingSearchPage> {
  if (isDemoMode()) return { hits: [], hasMore: false };
  const client = requireSupabase();
  const collected: MarketingSearchHit[] = [];
  let cursor = 0;
  let exhausted = false;

  while (collected.length <= offset + limit && !exhausted) {
    let q = client.from('public_marketing_listings').select('*');
    if (filters.listingType) q = q.eq('listing_type', filters.listingType);
    if (filters.city) q = q.ilike('city', `%${filters.city}%`);
    if (filters.region) q = q.ilike('region', `%${filters.region}%`);
    if (filters.neighborhood) q = q.ilike('neighborhood', `%${filters.neighborhood}%`);
    if (filters.minPrice) q = q.gte('asking_price', filters.minPrice);
    if (filters.maxPrice) q = q.lte('asking_price', filters.maxPrice);
    const { data, error } = await q
      .order('published_at', { ascending: false })
      .order('id', { ascending: true })
      .range(cursor, cursor + SEARCH_BATCH - 1);
    throwIfError(error);
    const rows = (data ?? []) as Record<string, unknown>[];
    if (rows.length < SEARCH_BATCH) exhausted = true;
    cursor += rows.length;
    for (const row of rows) {
      const hit = mapHit(row);
      if (hitMatches(hit, row, filters)) collected.push(hit);
    }
    if (rows.length === 0) exhausted = true;
  }

  return {
    hits: collected.slice(offset, offset + limit),
    hasMore: collected.length > offset + limit,
  };
}

export async function searchPublishedMarketingListings(
  filters: MarketingSearchFilters = {},
): Promise<MarketingSearchHit[]> {
  const page = await searchPublishedMarketingListingsPage(filters, 0, 24);
  return page.hits;
}