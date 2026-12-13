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
export async function searchPublishedMarketingListings(
  filters: MarketingSearchFilters = {},
): Promise<MarketingSearchHit[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  let q = client.from('public_marketing_listings').select('*');
  if (filters.listingType) q = q.eq('listing_type', filters.listingType);
  if (filters.city) q = q.ilike('city', `%${filters.city}%`);
  if (filters.region) q = q.ilike('region', `%${filters.region}%`);
  if (filters.neighborhood) q = q.ilike('neighborhood', `%${filters.neighborhood}%`);
  const { data, error } = await q.order('published_at', { ascending: false }).limit(80);
  throwIfError(error);
  const query = (filters.query ?? '').trim().toLowerCase();

  return (data ?? [])
    .map((row) => {
      const attrs = coerceMarketingAttributes((row as { attributes?: unknown }).attributes);
      return {
        id: String((row as { id: string }).id),
        title: String((row as { title: string }).title),
        city: ((row as { city?: string }).city as string) ?? null,
        neighborhood: ((row as { neighborhood?: string }).neighborhood as string) ?? null,
        asking_price:
          (row as { asking_price?: number }).asking_price != null
            ? Number((row as { asking_price: number }).asking_price)
            : null,
        listing_type: (row as { listing_type: 'sale' | 'rent' }).listing_type,
        subtype: attrs?.subtype ?? null,
        rooms: attrs?.rooms ?? null,
        area_sqm:
          attrs?.builtAreaSqm ??
          ((row as { area_sqm?: number }).area_sqm != null
            ? Number((row as { area_sqm: number }).area_sqm)
            : null),
      };
    })
    .filter((hit) => {
      if (filters.subtype && hit.subtype !== filters.subtype) return false;
      if (filters.minRooms && (hit.rooms ?? 0) < filters.minRooms) return false;
      if (filters.minPrice && (hit.asking_price ?? 0) < filters.minPrice) return false;
      if (filters.maxPrice && (hit.asking_price ?? Infinity) > filters.maxPrice) return false;
      if (filters.minAreaSqm && (hit.area_sqm ?? 0) < filters.minAreaSqm) return false;
      if (filters.neighborhood && !hit.neighborhood?.includes(filters.neighborhood)) return false;
      const row = data?.find((r) => (r as { id: string }).id === hit.id) as { attributes?: unknown } | undefined;
      const attrs = coerceMarketingAttributes(row?.attributes);
      if (filters.requiredAmenities?.length) {
        if (!attrs) return false;
        for (const key of filters.requiredAmenities) {
          if (attrs.amenities[key as AmenityKey] !== true) return false;
        }
      }
      if (filters.industrialTruckAccess) {
        if (attrs?.industrial?.truckAccess !== true) return false;
      }
      if (filters.storeDisplayWindow) {
        if (attrs?.commercialStore?.displayWindow !== true) return false;
      }
      if (!query) return true;
      return (
        hit.title.toLowerCase().includes(query) ||
        (hit.city ?? '').toLowerCase().includes(query)
      );
    });
}