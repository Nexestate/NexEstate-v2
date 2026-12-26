import type { MarketingSearchFilters } from './marketingListingSearch';
import { AMENITY_LABELS, CONDITION_LABELS, MARKETING_SUBTYPE_LABELS, type MarketingPropertySubtype, type PropertyCondition } from './marketingListingAttributes';
import { parseHebrewListingQuery } from './hebrewListingQueryParser';

const CATEGORY_SUBTYPE: Record<string, MarketingPropertySubtype> = {
  דירות: 'apartment',
  בתים: 'detached_house',
  משרדים: 'office',
  חנויות: 'store',
  מחסנים: 'warehouse',
  תעשייה: 'industrial',
  מגרשים: 'plot',
  מסחרי: 'commercial_space',
  השקעה: 'income_property',
};

export type MarketSearchState = {
  q: string;
  filters: MarketingSearchFilters;
  parsedLabels: string[];
  unrecognized: boolean;
};

function labelsFromParsed(parsed: ReturnType<typeof parseHebrewListingQuery>): string[] {
  const labels: string[] = [];
  if (parsed.city) labels.push(`עיר: ${parsed.city}`);
  if (parsed.listingType) labels.push(parsed.listingType === 'rent' ? 'השכרה' : 'מכירה');
  if (parsed.minRooms) labels.push(`${parsed.minRooms} חדרים`);
  if (parsed.minPrice) labels.push(`מ-₪${parsed.minPrice.toLocaleString('he-IL')}`);
  if (parsed.maxPrice) labels.push(`עד ₪${parsed.maxPrice.toLocaleString('he-IL')}`);
  if (parsed.region) labels.push(`אזור: ${parsed.region}`);
  if (parsed.subtype) labels.push(`סוג: ${MARKETING_SUBTYPE_LABELS[parsed.subtype]}`);
  if (parsed.industrialTruckAccess) labels.push('גישה למשאית');
  if (parsed.storeDisplayWindow) labels.push('חזית מסחרית');
  if (parsed.condition === 'new_from_contractor') labels.push('מקבלן');
  for (const amenity of parsed.amenityHints) labels.push(amenity.label);
  return labels;
}

export function readMarketSearchState(params: URLSearchParams): MarketSearchState {
  const q = (params.get('q') ?? '').trim();
  const listingType = params.get('type');
  const category = params.get('category');
  const parsed = q ? parseHebrewListingQuery(q) : null;
  const filters: MarketingSearchFilters = {};

  if (listingType === 'rent' || listingType === 'sale') filters.listingType = listingType;
  if (category && Object.prototype.hasOwnProperty.call(CATEGORY_SUBTYPE, category)) filters.subtype = CATEGORY_SUBTYPE[category];

  if (parsed) {
    filters.query = parsed.query;
    filters.city = parsed.city ?? filters.city;
    filters.region = parsed.region ?? filters.region;
    filters.listingType ??= parsed.listingType;
    filters.subtype = parsed.subtype ?? filters.subtype;
    filters.minRooms = parsed.minRooms ?? filters.minRooms;
    filters.minPrice = parsed.minPrice ?? filters.minPrice;
    filters.maxPrice = parsed.maxPrice ?? filters.maxPrice;
    filters.requiredAmenities = parsed.requiredAmenities?.length
      ? parsed.requiredAmenities
      : parsed.amenityHints.filter((a) => a.required).map((a) => a.key);
    filters.industrialTruckAccess = parsed.industrialTruckAccess ?? filters.industrialTruckAccess;
    filters.storeDisplayWindow = parsed.storeDisplayWindow ?? filters.storeDisplayWindow;
    filters.condition = parsed.condition ?? filters.condition;
  }

  const parsedLabels = parsed ? labelsFromParsed(parsed) : [];
  for (const key of ['city', 'region', 'neighborhood', 'subtype', 'minRooms', 'minPrice', 'maxPrice', 'minAreaSqm'] as const) {
    const raw = params.get(key);
    if (raw === null) continue;
    if (key === 'city' || key === 'region' || key === 'neighborhood') filters[key] = raw || undefined;
    else if (key === 'subtype') {
      filters.subtype = Object.prototype.hasOwnProperty.call(MARKETING_SUBTYPE_LABELS, raw)
        ? raw as MarketingPropertySubtype : undefined;
    } else {
      const value = Number(raw);
      filters[key] = Number.isFinite(value) && value > 0 ? value : undefined;
    }
  }
  if (listingType === '') filters.listingType = undefined;
  if (params.has('amenities')) {
    filters.requiredAmenities = [...new Set(params.getAll('amenities').filter((key) =>
      Object.prototype.hasOwnProperty.call(AMENITY_LABELS, key)))];
  }
  if (params.has('condition')) {
    const value = params.get('condition') ?? '';
    filters.condition = Object.prototype.hasOwnProperty.call(CONDITION_LABELS, value)
      ? value as PropertyCondition : undefined;
  }
  for (const key of ['industrialTruckAccess', 'storeDisplayWindow'] as const) {
    if (params.has(key)) filters[key] = params.get(key) === '1';
  }
  const unrecognized = Boolean(q) && parsedLabels.length === 0;
  if (unrecognized) filters.query = q;

  const selected = parsed?.amenityHints.filter((item) => filters.requiredAmenities?.includes(item.key)) ?? [];
  return { q, filters, parsedLabels: parsed ? labelsFromParsed({ ...parsed, ...filters, amenityHints: selected }) : [], unrecognized };
}

export function writeMarketSearchParams(state: {
  q?: string;
  filters: MarketingSearchFilters;
}): URLSearchParams {
  const next = new URLSearchParams();
  if (state.q?.trim()) next.set('q', state.q.trim());
  const defaults = readMarketSearchState(next).filters;
  for (const key of ['listingType', 'city', 'region', 'neighborhood', 'subtype', 'condition', 'minRooms', 'minPrice', 'maxPrice', 'minAreaSqm'] as const) {
    const value = state.filters[key];
    if (value !== defaults[key] || key === 'listingType' && value) {
      next.set(key === 'listingType' ? 'type' : key, String(value ?? ''));
    }
  }
  const amenities = state.filters.requiredAmenities ?? [];
  if (amenities.length || defaults.requiredAmenities?.length) {
    if (!amenities.length) next.set('amenities', '');
    for (const key of amenities) next.append('amenities', key);
  }
  for (const key of ['industrialTruckAccess', 'storeDisplayWindow'] as const) {
    if (state.filters[key] !== defaults[key]) next.set(key, state.filters[key] ? '1' : '0');
  }
  return next;
}
