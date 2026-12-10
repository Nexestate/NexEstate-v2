import type { PropertyKind } from '../types';
import type { ClientType } from '../types/domain';
import {
  parseClientMatchingPreferences,
  type ClientDealPreference,
  type ClientMatchingPreferences,
} from './clientMatchingPreferences';
import {
  coerceMarketingAttributes,
  MARKETING_SUBTYPE_LABELS,
  type MarketingListingAttributes,
  type MarketingPropertySubtype,
} from './marketingListingAttributes';
import { marketingSubtypeToPropertyKind } from './marketingSubtypeMap';
import { AMENITY_LABELS } from './marketingListingAttributes';

export type BrokerListingForMatch = {
  id: string;
  title: string;
  listingType: 'sale' | 'rent';
  city: string | null;
  region: string | null;
  neighborhood: string | null;
  askingPrice: number | null;
  areaSqm: number | null;
  attributes: MarketingListingAttributes | null;
};

export type ClientProfileForMatch = {
  type: ClientType;
  budget_min?: number;
  budget_max?: number;
  preferred_cities?: string[];
  preferred_kinds?: PropertyKind[];
  min_rooms?: number;
  min_area?: number;
  matching_preferences?: ClientMatchingPreferences | Record<string, unknown> | null;
};

export type MatchFitLevel = 'strong' | 'partial' | 'exploratory';

export type ClientListingMatchExplanation = {
  listingId: string;
  title: string;
  city: string;
  listingType: 'sale' | 'rent';
  askingPrice: number | null;
  subtypeLabel: string | null;
  fitLevel: MatchFitLevel;
  summary: string;
  met: string[];
  gaps: string[];
  unknown: string[];
};

function normalizeText(s: string): string {
  return s.trim().toLowerCase();
}

function cityMatches(listingCity: string | null, preferred: string[]): boolean {
  if (!preferred.length) return true;
  if (!listingCity) return false;
  const n = normalizeText(listingCity);
  return preferred.some((c) => {
    const p = normalizeText(c);
    return n.includes(p) || p.includes(n);
  });
}

function regionMatches(region: string | null, prefs: string[]): boolean {
  if (!prefs.length) return true;
  if (!region) return false;
  const n = normalizeText(region);
  return prefs.some((r) => normalizeText(r).includes(n) || n.includes(normalizeText(r)));
}

function neighborhoodMatches(neighborhood: string | null, prefs: string[]): boolean {
  if (!prefs.length) return true;
  if (!neighborhood) return false;
  const n = normalizeText(neighborhood);
  return prefs.some((x) => normalizeText(x).includes(n) || n.includes(normalizeText(x)));
}

function dealTypeOk(
  clientDeal: ClientDealPreference,
  listingType: 'sale' | 'rent',
): { ok: boolean; gap?: string } {
  if (clientDeal === 'any') return { ok: true };
  if (clientDeal === listingType) return { ok: true };
  return {
    ok: false,
    gap:
      clientDeal === 'sale'
        ? 'הלקוח מחפש מכירה — המודעה להשכרה'
        : 'הלקוח מחפש השכרה — המודעה למכירה',
  };
}

function kindOk(
  subtype: MarketingPropertySubtype | undefined,
  preferredKinds: PropertyKind[] | undefined,
  subtypes: MarketingPropertySubtype[] | undefined,
): { ok: boolean; gap?: string; unknown?: string } {
  if (subtypes?.length && subtype && !subtypes.includes(subtype)) {
    return { ok: false, gap: `סוג נכס במודעה (${MARKETING_SUBTYPE_LABELS[subtype]}) לא ברשימת המועדפים` };
  }
  if (!preferredKinds?.length) {
    if (!subtypes?.length) return { ok: true, unknown: 'לא הוגדרו סוגי נכס מועדפים ללקוח' };
    return { ok: true };
  }
  if (!subtype) return { ok: true, unknown: 'למודעה לא צוין סוג נכס מפורט' };
  const kind = marketingSubtypeToPropertyKind(subtype);
  if (!preferredKinds.includes(kind)) {
    return { ok: false, gap: `סוג נכס גס (${kind}) אינו בין המועדפים` };
  }
  return { ok: true };
}

function amenityState(attrs: MarketingListingAttributes | null, key: string): boolean | undefined {
  return attrs?.amenities?.[key as keyof NonNullable<MarketingListingAttributes['amenities']>];
}

export function explainListingForClient(
  client: ClientProfileForMatch,
  listing: BrokerListingForMatch,
): ClientListingMatchExplanation | null {
  const prefs = parseClientMatchingPreferences(client.matching_preferences ?? null);
  const attrs = listing.attributes ?? coerceMarketingAttributes(null);
  const subtype = attrs?.subtype;
  const met: string[] = [];
  const gaps: string[] = [];
  const unknown: string[] = [];

  const dealPref =
    prefs.dealType && prefs.dealType !== 'any'
      ? prefs.dealType
      : defaultDealFromType(client.type);
  const deal = dealTypeOk(dealPref, listing.listingType);
  if (!deal.ok) gaps.push(deal.gap!);
  else met.push(listing.listingType === 'rent' ? 'השכרה — תואם לביקוש' : 'מכירה — תואם לביקוש');

  if (client.preferred_cities?.length) {
    if (cityMatches(listing.city, client.preferred_cities)) {
      met.push(`עיר: ${listing.city ?? '—'}`);
    } else {
      gaps.push(`עיר המודעה (${listing.city ?? 'לא צוינה'}) אינה ברשימת הערים המבוקשות`);
    }
  } else {
    unknown.push('לא הוגדרו ערים מועדפות ללקוח');
  }

  if (prefs.regions?.length) {
    if (regionMatches(listing.region, prefs.regions)) met.push(`אזור: ${listing.region}`);
    else gaps.push(`אזור המודעה אינו תואם (${listing.region ?? 'לא צוין'})`);
  }

  if (prefs.neighborhoods?.length) {
    if (neighborhoodMatches(listing.neighborhood, prefs.neighborhoods)) {
      met.push(`שכונה: ${listing.neighborhood}`);
    } else {
      gaps.push(`שכונה המודעה אינה ברשימה (${listing.neighborhood ?? 'לא צוינה'})`);
    }
  }

  const kind = kindOk(subtype, client.preferred_kinds, prefs.marketingSubtypes);
  if (kind.gap) gaps.push(kind.gap);
  else if (kind.unknown) unknown.push(kind.unknown);
  else if (subtype) met.push(`סוג: ${MARKETING_SUBTYPE_LABELS[subtype]}`);

  const price = listing.askingPrice;
  if (client.budget_min != null && price != null && price < client.budget_min) {
    gaps.push(`מחיר המודעה נמוך מהתקציב המינימלי של הלקוח`);
  } else if (client.budget_min != null && price == null) {
    unknown.push('למודעה לא הוגדר מחיר — לא ניתן לבדוק תקציב מינימום');
  }

  if (client.budget_max != null && price != null && price > client.budget_max) {
    gaps.push(`מחיר המודעה חורג מהתקציב המקסימלי`);
  } else if (client.budget_max != null && price == null) {
    unknown.push('למודעה לא הוגדר מחיר — לא ניתן לבדוק תקציב מקסימום');
  } else if (client.budget_max != null && price != null && price <= client.budget_max) {
    met.push('מחיר בטווח התקציב');
  } else if (client.budget_max == null && client.budget_min == null) {
    unknown.push('לא הוגדר תקציב ללקוח');
  }

  const rooms = attrs?.rooms;
  if (client.min_rooms != null) {
    if (rooms == null) unknown.push('למודעה לא צוין מספר חדרים');
    else if (rooms < client.min_rooms) gaps.push(`פחות מ-${client.min_rooms} חדרים (${rooms})`);
    else met.push(`${rooms} חדרים`);
  }

  const area = listing.areaSqm ?? attrs?.builtAreaSqm ?? null;
  if (client.min_area != null) {
    if (area == null) unknown.push('למודעה לא צוין שטח');
    else if (area < client.min_area) gaps.push(`שטח קטן מהמינימום (${area} מ״ר)`);
    else met.push(`${area} מ״ר`);
  }
  if (prefs.maxAreaSqm != null && area != null && area > prefs.maxAreaSqm) {
    gaps.push(`שטח גדול מהמקסימום המבוקש (${area} מ״ר)`);
  }

  for (const key of prefs.requiredAmenities ?? []) {
    const state = amenityState(attrs, key);
    const label = AMENITY_LABELS[key] ?? key;
    if (state === true) met.push(`חובה: ${label}`);
    else if (state === false) gaps.push(`חסר: ${label} (נדרש)`);
    else unknown.push(`למודעה לא צוין: ${label}`);
  }

  for (const key of prefs.preferredAmenities ?? []) {
    const state = amenityState(attrs, key);
    const label = AMENITY_LABELS[key] ?? key;
    if (state === true) met.push(`מועדף: ${label}`);
    else if (state === false) gaps.push(`אין ${label} (מועדף)`);
  }

  const commercial = prefs.commercial;
  if (commercial?.minRetailAreaSqm != null && attrs?.commercialStore?.retailAreaSqm != null) {
    if (attrs.commercialStore.retailAreaSqm >= commercial.minRetailAreaSqm) {
      met.push(`שטח מסחרי ${attrs.commercialStore.retailAreaSqm} מ״ר`);
    } else {
      gaps.push(`שטח מסחרי קטן מהנדרש`);
    }
  }
  if (commercial?.truckAccessRequired && attrs?.industrial?.truckAccess !== true) {
    if (attrs?.industrial?.truckAccess === false) gaps.push('אין גישת משאיות (נדרש)');
    else unknown.push('גישת משאיות — לא צוין במודעה');
  }
  if (commercial?.displayWindowRequired && attrs?.commercialStore?.displayWindow !== true) {
    if (attrs?.commercialStore?.displayWindow === false) gaps.push('אין חזית/ויטרינה (נדרש)');
    else unknown.push('ויטרינה — לא צוין במודעה');
  }

  if (!deal.ok) return null;
  if (client.preferred_cities?.length && !cityMatches(listing.city, client.preferred_cities)) {
    return null;
  }
  if (client.budget_max != null && price != null && price > client.budget_max) return null;
  if (client.min_rooms != null && rooms != null && rooms < client.min_rooms) return null;
  if (client.min_area != null && area != null && area < client.min_area) return null;
  for (const key of prefs.requiredAmenities ?? []) {
    if (amenityState(attrs, key) === false) return null;
  }
  if (!kind.ok && kind.gap && !kind.unknown) return null;

  let fitLevel: MatchFitLevel = 'exploratory';
  if (gaps.length === 0 && met.length >= 2) fitLevel = 'strong';
  else if (gaps.length === 0 || gaps.every((g) => g.includes('מועדף'))) fitLevel = 'partial';

  const summary =
    fitLevel === 'strong'
      ? 'התאמה טובה לפי הקריטריות שהוגדרו'
      : fitLevel === 'partial'
        ? 'מתאים חלקית — יש פערים או מידע חסר'
        : 'רלוונטי לבדיקה — חסרים נתונים או העדפות';

  return {
    listingId: listing.id,
    title: listing.title,
    city: listing.city ?? '',
    listingType: listing.listingType,
    askingPrice: listing.askingPrice,
    subtypeLabel: subtype ? MARKETING_SUBTYPE_LABELS[subtype] : null,
    fitLevel,
    summary,
    met,
    gaps,
    unknown,
  };
}

function defaultDealFromType(type: ClientType): ClientDealPreference {
  if (type === 'renter') return 'rent';
  if (type === 'buyer' || type === 'investor') return 'sale';
  return 'any';
}

export function rankClientListingMatches(
  items: ClientListingMatchExplanation[],
): ClientListingMatchExplanation[] {
  const order: Record<MatchFitLevel, number> = { strong: 0, partial: 1, exploratory: 2 };
  return [...items].sort((a, b) => {
    const d = order[a.fitLevel] - order[b.fitLevel];
    if (d !== 0) return d;
    return a.title.localeCompare(b.title, 'he');
  });
}