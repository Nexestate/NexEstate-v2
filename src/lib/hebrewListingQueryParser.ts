import type { MarketingSearchFilters } from './marketingListingSearch';
import type { MarketingPropertySubtype } from './marketingListingAttributes';

export type ParsedHebrewListingQuery = MarketingSearchFilters & {
  raw: string;
  amenityHints: { key: string; label: string; required: boolean }[];
};

const CITY_ALIASES: Record<string, string> = {
  'תל אביב': 'תל אביב',
  tlv: 'תל אביב',
  'ת״א': 'תל אביב',
  כרמיאל: 'כרמיאל',
  חיפה: 'חיפה',
  ירושלים: 'ירושלים',
  הרצליה: 'הרצליה',
  רעננה: 'רעננה',
};

function parseRooms(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d)?)\s*חדר/);
  if (m) return Number(m[1]);
  const m2 = text.match(/דירת\s*(\d+)/);
  if (m2) return Number(m2[1]);
  return undefined;
}

function parseMaxPrice(text: string): number | undefined {
  const normalized = text
    .replace(/מיליון וחצי/g, '1500000')
    .replace(/מיליון/g, '1000000')
    .replace(/אלף/g, '000');
  const m = normalized.match(/עד\s*([\d,.]+)/);
  if (m) return Number(m[1].replace(/,/g, ''));
  const m2 = normalized.match(/([\d,.]+)\s*שקל/);
  if (m2) return Number(m2[1].replace(/,/g, ''));
  return undefined;
}

function detectListingType(text: string): 'sale' | 'rent' | undefined {
  if (/להשכרה|שכירות|לשכור/.test(text)) return 'rent';
  if (/למכירה|לקנות|רכישה/.test(text)) return 'sale';
  return undefined;
}

/** חיפוש טבעי בעברית — ללא API חיצוני; מחזיר מסננים להצגה ולעריכה. */
export function parseHebrewListingQuery(raw: string): ParsedHebrewListingQuery {
  const text = raw.trim().toLowerCase();
  const amenityHints: ParsedHebrewListingQuery['amenityHints'] = [];
  let city: string | undefined;
  for (const [key, value] of Object.entries(CITY_ALIASES)) {
    if (text.includes(key.toLowerCase())) {
      city = value;
      break;
    }
  }
  if (/חניה|חניות/.test(text)) amenityHints.push({ key: 'parking', label: 'חניה', required: true });
  if (/מעלית/.test(text)) amenityHints.push({ key: 'elevator', label: 'מעלית', required: true });
  if (/ממ["״']ד|ממד/.test(text)) amenityHints.push({ key: 'mamad', label: 'ממ״ד', required: true });
  if (/מרפסת/.test(text)) amenityHints.push({ key: 'balcony', label: 'מרפסת', required: true });
  if (/גינה/.test(text)) amenityHints.push({ key: 'garden', label: 'גינה', required: true });
  let region: string | undefined;
  if (/בצפון|אזור הצפון|צפון/.test(text)) region = 'צפון';
  if (/במרכז|אזור המרכז/.test(text)) region = 'מרכז';
  const base = {
    raw,
    city,
    region,
    listingType: detectListingType(text),
    maxPrice: parseMaxPrice(text),
    amenityHints,
    requiredAmenities: amenityHints.filter((a) => a.required).map((a) => a.key),
  };
  if (/משרד/.test(text))
    return { ...base, subtype: 'office' as MarketingPropertySubtype, minRooms: undefined };
  if (/מחסן/.test(text))
    return { ...base, subtype: 'warehouse' as MarketingPropertySubtype, industrialTruckAccess: true };
  if (/חנות|חזית מסחרית/.test(text))
    return { ...base, subtype: 'store' as MarketingPropertySubtype, storeDisplayWindow: true };
  if (/מגרש/.test(text))
    return { ...base, subtype: 'plot' as MarketingPropertySubtype, listingType: base.listingType ?? 'sale' };
  if (/בית פרטי|בית/.test(text))
    return {
      ...base,
      subtype: 'detached_house' as MarketingPropertySubtype,
      minRooms: parseRooms(text),
      listingType: base.listingType ?? 'sale',
    };
  if (/דירה|דירת/.test(text))
    return {
      ...base,
      subtype: 'apartment' as MarketingPropertySubtype,
      minRooms: parseRooms(text),
      listingType: base.listingType ?? 'sale',
    };
  return {
    raw,
    query: raw,
    city,
    listingType: detectListingType(text),
    subtype: undefined as MarketingPropertySubtype | undefined,
    minRooms: parseRooms(text),
    maxPrice: parseMaxPrice(text),
    amenityHints,
  };
}