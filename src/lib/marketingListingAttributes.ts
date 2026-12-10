/** Structured marketing listing data — filterable; Wave C search consumes this. */

export const MARKETING_ATTR_SCHEMA_VERSION = 1 as const;

/** undefined = לא צוין · true = קיים · false = אין */
export type TriState = boolean | undefined;

export type MarketingPropertySubtype =
  | 'apartment'
  | 'garden_apartment'
  | 'penthouse'
  | 'duplex'
  | 'detached_house'
  | 'cottage'
  | 'housing_unit'
  | 'studio'
  | 'office'
  | 'store'
  | 'clinic'
  | 'commercial_space'
  | 'industrial'
  | 'warehouse'
  | 'logistics'
  | 'office_tower'
  | 'plot'
  | 'income_property'
  | 'other';

export type PropertyCondition =
  | 'new_from_contractor'
  | 'new'
  | 'renovated'
  | 'well_maintained'
  | 'needs_renovation'
  | 'shell';

export type ParkingKind = 'street' | 'covered' | 'underground' | 'robotic' | 'none' | undefined;

export type AmenityKey =
  | 'parking'
  | 'covered_parking'
  | 'elevator'
  | 'mamad'
  | 'ac'
  | 'balcony'
  | 'sun_balcony'
  | 'sukkah_balcony'
  | 'storage'
  | 'garden'
  | 'yard'
  | 'pool'
  | 'furnished'
  | 'partial_furnished'
  | 'accessible'
  | 'solar_heater'
  | 'bars'
  | 'separate_entrance'
  | 'smart_home'
  | 'open_view'
  | 'sea_view'
  | 'ev_charging'
  | 'gym_in_building'
  | 'concierge'
  | 'pets_allowed'
  | 'long_term_rent'
  | 'short_term_rent'
  | 'roommates';

export type CommercialOfficeAttrs = {
  workRooms?: number;
  meetingRoom?: TriState;
  workstations?: number;
  openSpace?: TriState;
  kitchenette?: TriState;
  managementFeeMonthly?: number;
  parkingSpaces?: number;
};

export type CommercialStoreAttrs = {
  retailAreaSqm?: number;
  storefrontMeters?: number;
  displayWindow?: TriState;
  streetEntrance?: TriState;
  storageAreaSqm?: number;
  galleryLevel?: TriState;
};

export type IndustrialAttrs = {
  ceilingHeightM?: number;
  truckAccess?: TriState;
  loadingDock?: TriState;
  threePhasePower?: TriState;
  freightElevator?: TriState;
  storageAreaSqm?: number;
};

export type PlotAttrs = {
  landAreaSqm?: number;
  zoningReported?: string;
  buildingRightsReported?: string;
  utilitiesReported?: string;
  planningStatusReported?: string;
};

export type IncomePropertyAttrs = {
  monthlyIncomeReported?: number;
  annualIncomeReported?: number;
  grossYieldPercent?: number;
  occupancyReported?: string;
};

export type MarketingListingAttributes = {
  schemaVersion: typeof MARKETING_ATTR_SCHEMA_VERSION;
  subtype: MarketingPropertySubtype;
  showExactAddress?: boolean;
  builtAreaSqm?: number;
  plotAreaSqm?: number;
  balconyAreaSqm?: number;
  rooms?: number;
  bedrooms?: number;
  bathrooms?: number;
  serviceRooms?: number;
  floor?: number;
  totalFloors?: number;
  levels?: number;
  yearBuilt?: number;
  condition?: PropertyCondition;
  parkingSpots?: number;
  parkingKind?: ParkingKind;
  balconyCount?: number;
  airDirections?: string[];
  availableFrom?: string;
  immediateEntry?: TriState;
  flexibleEntry?: TriState;
  vacant?: TriState;
  rented?: TriState;
  amenities: Partial<Record<AmenityKey, TriState>>;
  commercialOffice?: CommercialOfficeAttrs;
  commercialStore?: CommercialStoreAttrs;
  industrial?: IndustrialAttrs;
  plot?: PlotAttrs;
  income?: IncomePropertyAttrs;
  priceFlexible?: TriState;
  arnonaMonthly?: number;
  hoaMonthly?: number;
  vatIncluded?: TriState;
  exclusivity?: TriState;
};

export const MARKETING_SUBTYPE_LABELS: Record<MarketingPropertySubtype, string> = {
  apartment: 'דירה',
  garden_apartment: 'דירת גן',
  penthouse: 'פנטהאוז',
  duplex: 'דופלקס',
  detached_house: 'בית פרטי',
  cottage: "קוטג'",
  housing_unit: 'יחידת דיור',
  studio: 'סטודיו',
  office: 'משרד',
  store: 'חנות',
  clinic: 'קליניקה',
  commercial_space: 'חלל מסחרי',
  industrial: 'מבנה תעשייה',
  warehouse: 'מחסן',
  logistics: 'מבנה לוגיסטי',
  office_tower: 'בניין משרדים',
  plot: 'מגרש',
  income_property: 'נכס מניב',
  other: 'אחר',
};

export const RESIDENTIAL_SUBTYPES: MarketingPropertySubtype[] = [
  'apartment',
  'garden_apartment',
  'penthouse',
  'duplex',
  'detached_house',
  'cottage',
  'housing_unit',
  'studio',
];

export const COMMERCIAL_SUBTYPES: MarketingPropertySubtype[] = [
  'office',
  'store',
  'clinic',
  'commercial_space',
  'industrial',
  'warehouse',
  'logistics',
  'office_tower',
  'plot',
  'income_property',
  'other',
];

export const CONDITION_LABELS: Record<PropertyCondition, string> = {
  new_from_contractor: 'חדש מקבלן',
  new: 'חדש',
  renovated: 'משופץ',
  well_maintained: 'שמור',
  needs_renovation: 'דורש שיפוץ',
  shell: 'מעטפת',
};

export const AMENITY_LABELS: Record<AmenityKey, string> = {
  parking: 'חניה',
  covered_parking: 'חניה מקורה',
  elevator: 'מעלית',
  mamad: 'ממ״ד',
  ac: 'מיזוג אוויר',
  balcony: 'מרפסת',
  sun_balcony: 'מרפסת שמש',
  sukkah_balcony: 'מרפסת סוכה',
  storage: 'מחסן',
  garden: 'גינה',
  yard: 'חצר',
  pool: 'בריכה',
  furnished: 'ריהוט',
  partial_furnished: 'ריהוט חלקי',
  accessible: 'נגישות',
  solar_heater: 'דוד שמש',
  bars: 'סורגים',
  separate_entrance: 'כניסה נפרדת',
  smart_home: 'בית חכם',
  open_view: 'נוף פתוח',
  sea_view: 'נוף לים',
  ev_charging: 'עמדת טעינה לרכב חשמלי',
  gym_in_building: 'חדר כושר בבניין',
  concierge: 'שומר / לובי מאויש',
  pets_allowed: 'בעלי חיים מותרים',
  long_term_rent: 'שכירות לטווח ארוך',
  short_term_rent: 'שכירות לטווח קצר',
  roommates: 'מתאים לשותפים',
};

export const RENT_ONLY_AMENITIES: AmenityKey[] = [
  'pets_allowed',
  'long_term_rent',
  'short_term_rent',
  'roommates',
];

export function emptyMarketingAttributes(
  subtype: MarketingPropertySubtype = 'apartment',
): MarketingListingAttributes {
  return {
    schemaVersion: MARKETING_ATTR_SCHEMA_VERSION,
    subtype,
    amenities: {},
  };
}

export function subtypeGroup(subtype: MarketingPropertySubtype): 'residential' | 'commercial' {
  return RESIDENTIAL_SUBTYPES.includes(subtype) ? 'residential' : 'commercial';
}

export function coerceMarketingAttributes(raw: unknown): MarketingListingAttributes | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as MarketingListingAttributes;
  if (o.schemaVersion !== MARKETING_ATTR_SCHEMA_VERSION) return null;
  if (!o.subtype || !MARKETING_SUBTYPE_LABELS[o.subtype]) return null;
  return {
    ...emptyMarketingAttributes(o.subtype),
    ...o,
    amenities: { ...(o.amenities ?? {}) },
  };
}

export function amenitiesForDisplay(attrs: MarketingListingAttributes): AmenityKey[] {
  return (Object.keys(attrs.amenities) as AmenityKey[]).filter(
    (k) => attrs.amenities[k] === true && AMENITY_LABELS[k],
  );
}