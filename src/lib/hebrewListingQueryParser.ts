import type { MarketingSearchFilters } from './marketingListingSearch';
import type { MarketingPropertySubtype, PropertyCondition } from './marketingListingAttributes';

export type ParsedHebrewListingQuery = MarketingSearchFilters & {
  raw: string;
  amenityHints: { key: string; label: string; required: boolean }[];
};

const CITY_ALIASES: Record<string, string> = {
  'תל אביב': 'תל אביב',
  'תל אביב יפו': 'תל אביב',
  tlv: 'תל אביב',
  'ת״א': 'תל אביב',
  'ת"א': 'תל אביב',
  כרמיאל: 'כרמיאל',
  חיפה: 'חיפה',
  ירושלים: 'ירושלים',
  הרצליה: 'הרצליה',
  'הרצליה פיתוח': 'הרצליה',
  רעננה: 'רעננה',
  'רמת גן': 'רמת גן',
  'ראשון לציון': 'ראשון לציון',
  'פתח תקווה': 'פתח תקווה',
  'באר שבע': 'באר שבע',
  נתניה: 'נתניה',
  אשדוד: 'אשדוד',
  אשקלון: 'אשקלון',
  חולון: 'חולון',
  'בת ים': 'בת ים',
  'בני ברק': 'בני ברק',
  'כפר סבא': 'כפר סבא',
  הוד: 'הוד השרון',
  'הוד השרון': 'הוד השרון',
  'מודיעין': 'מודיעין',
  רחובות: 'רחובות',
  לוד: 'לוד',
  רמלה: 'רמלה',
  עכו: 'עכו',
  נהריה: 'נהריה',
  טבריה: 'טבריה',
  אילת: 'אילת',
  'בית שמש': 'בית שמש',
  'גבעתיים': 'גבעתיים',
  'רמת השרון': 'רמת השרון',
};

function parseRooms(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d)?)\s*חדר/);
  if (m) return Number(m[1]);
  const m2 = text.match(/דירת\s*(\d+)/);
  if (m2) return Number(m2[1]);
  return undefined;
}

function parseMoneyToken(raw: string): number | undefined {
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

function normalizePriceText(text: string): string {
  return text
    .replace(/מיליון וחצי/g, '1500000')
    .replace(/(\d+(?:\.\d+)?)\s*(מיליון|אלף)/g, (_, value, unit) => String(Number(value) * (unit === 'מיליון' ? 1e6 : 1e3)))
    .replace(/מיליון/g, '1000000');
}

function parseMaxPrice(text: string): number | undefined {
  const normalized = normalizePriceText(text);
  const m = normalized.match(/עד\s*([\d,.]+)/);
  if (m) return parseMoneyToken(m[1]);
  if (parseMinPrice(text) !== undefined) return undefined;
  const m2 = normalized.match(/([\d,.]+)\s*שקל/);
  if (m2) return parseMoneyToken(m2[1]);
  return undefined;
}

function parseMinPrice(text: string): number | undefined {
  const normalized = normalizePriceText(text);
  const m = normalized.match(/(?:מעל|החל מ-|החל מ|מ-)\s*([\d,.]+)/);
  if (m) return parseMoneyToken(m[1]);
  return undefined;
}

function detectListingType(text: string): 'sale' | 'rent' | undefined {
  if (/להשכרה|שכירות|לשכור|שוכר/.test(text)) return 'rent';
  if (/למכירה|לקנות|רכישה|לקנייה/.test(text)) return 'sale';
  return undefined;
}

function detectSubtype(text: string): MarketingPropertySubtype | undefined {
  if (/פנטהאוז|פנטהאוס/.test(text)) return 'penthouse';
  if (/דופלקס/.test(text)) return 'duplex';
  if (/דירת גן|דירת־גן/.test(text)) return 'garden_apartment';
  if (/סטודיו/.test(text)) return 'studio';
  if (/יחידת דיור/.test(text)) return 'housing_unit';
  if (/קוטג/.test(text)) return 'cottage';
  if (/משרד/.test(text)) return 'office';
  if (/מחסן/.test(text) && !/מחסן דירתי|מחסן בבית/.test(text)) return 'warehouse';
  if (/לוגיסט/.test(text)) return 'logistics';
  if (/תעשי/.test(text)) return 'industrial';
  if (/חנות|חזית מסחרית/.test(text)) return 'store';
  if (/קליניק/.test(text)) return 'clinic';
  if (/מסחרי|מרכז מסחרי/.test(text)) return 'commercial_space';
  if (/מגרש|קרקע/.test(text)) return 'plot';
  if (/מניב|להשקעה|השקעה/.test(text)) return 'income_property';
  if (/בית פרטי|בית/.test(text)) return 'detached_house';
  if (/דירה|דירת/.test(text)) return 'apartment';
  return undefined;
}

/** חיפוש טבעי בעברית — ללא API חיצוני; מחזיר מסננים להצגה ולעריכה. */
export function parseHebrewListingQuery(raw: string): ParsedHebrewListingQuery {
  const text = raw.trim().toLowerCase();
  const amenityHints: ParsedHebrewListingQuery['amenityHints'] = [];
  let city: string | undefined;
  const cityKeys = Object.keys(CITY_ALIASES).sort((a, b) => b.length - a.length);
  for (const key of cityKeys) {
    if (text.includes(key.toLowerCase())) {
      city = CITY_ALIASES[key];
      break;
    }
  }
  if (/חניה|חניות/.test(text)) amenityHints.push({ key: 'parking', label: 'חניה', required: true });
  if (/מעלית/.test(text)) amenityHints.push({ key: 'elevator', label: 'מעלית', required: true });
  if (/ממ["״']ד|ממד/.test(text)) amenityHints.push({ key: 'mamad', label: 'ממ״ד', required: true });
  if (/מרפסת/.test(text)) amenityHints.push({ key: 'balcony', label: 'מרפסת', required: true });
  if (/גינה/.test(text)) amenityHints.push({ key: 'garden', label: 'גינה', required: true });
  if (/מחסן דירתי|מחסן בבית/.test(text)) amenityHints.push({ key: 'storage', label: 'מחסן', required: true });
  if (/מזגן|מיזוג/.test(text)) amenityHints.push({ key: 'ac', label: 'מיזוג', required: true });
  if (/מרוהט/.test(text)) amenityHints.push({ key: 'furnished', label: 'מרוהט', required: true });

  let region: string | undefined;
  if (/בצפון|אזור הצפון|צפון/.test(text)) region = 'צפון';
  if (/במרכז|אזור המרכז|מרכז/.test(text)) region = 'מרכז';
  if (/בדרום|אזור הדרום|דרום/.test(text)) region = 'דרום';
  if (/שרון/.test(text)) region = 'שרון';
  if (/שפלה/.test(text)) region = 'שפלה';

  const subtype = detectSubtype(text);
  const listingType = detectListingType(text) ?? (subtype === 'plot' || subtype === 'income_property' ? 'sale' : undefined);
  const condition: PropertyCondition | undefined = /מקבלן|פרויקט חדש|דירה חדשה מקבלן/.test(text)
    ? 'new_from_contractor'
    : undefined;

  const structured = Boolean(
    city ||
      region ||
      listingType ||
      subtype ||
      parseRooms(text) ||
      parseMaxPrice(text) ||
      parseMinPrice(text) ||
      amenityHints.length ||
      condition,
  );

  return {
    raw,
    query: structured ? undefined : raw.trim() || undefined,
    city,
    region,
    listingType,
    subtype,
    minRooms: subtype === 'office' || subtype === 'warehouse' || subtype === 'plot' ? undefined : parseRooms(text),
    minPrice: parseMinPrice(text),
    maxPrice: parseMaxPrice(text),
    amenityHints,
    requiredAmenities: amenityHints.filter((a) => a.required).map((a) => a.key),
    industrialTruckAccess: /משאית/.test(text) ? true : undefined,
    storeDisplayWindow: /חזית מסחרית|חלון ראווה/.test(text) ? true : undefined,
    condition,
  };
}
