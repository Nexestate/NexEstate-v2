import type { AmenityKey, MarketingPropertySubtype } from './marketingListingAttributes';

export const CLIENT_MATCHING_PREFS_SCHEMA = 1 as const;

export type ClientDealPreference = 'sale' | 'rent' | 'any';

export type ClientCommercialRequirements = {
  minRetailAreaSqm?: number;
  truckAccessRequired?: boolean;
  displayWindowRequired?: boolean;
  minWorkRooms?: number;
};

export type ClientMatchingPreferences = {
  schemaVersion: typeof CLIENT_MATCHING_PREFS_SCHEMA;
  dealType?: ClientDealPreference;
  regions?: string[];
  neighborhoods?: string[];
  marketingSubtypes?: MarketingPropertySubtype[];
  requiredAmenities?: AmenityKey[];
  preferredAmenities?: AmenityKey[];
  maxAreaSqm?: number;
  commercial?: ClientCommercialRequirements;
};

export function emptyClientMatchingPreferences(): ClientMatchingPreferences {
  return { schemaVersion: CLIENT_MATCHING_PREFS_SCHEMA };
}

export function parseClientMatchingPreferences(raw: unknown): ClientMatchingPreferences {
  if (!raw || typeof raw !== 'object') return emptyClientMatchingPreferences();
  const o = raw as Record<string, unknown>;
  const commercial = o.commercial as ClientCommercialRequirements | undefined;
  return {
    schemaVersion: CLIENT_MATCHING_PREFS_SCHEMA,
    dealType: o.dealType as ClientDealPreference | undefined,
    regions: Array.isArray(o.regions) ? (o.regions as string[]).filter(Boolean) : undefined,
    neighborhoods: Array.isArray(o.neighborhoods)
      ? (o.neighborhoods as string[]).filter(Boolean)
      : undefined,
    marketingSubtypes: Array.isArray(o.marketingSubtypes)
      ? (o.marketingSubtypes as MarketingPropertySubtype[])
      : undefined,
    requiredAmenities: Array.isArray(o.requiredAmenities)
      ? (o.requiredAmenities as AmenityKey[])
      : undefined,
    preferredAmenities: Array.isArray(o.preferredAmenities)
      ? (o.preferredAmenities as AmenityKey[])
      : undefined,
    maxAreaSqm:
      typeof o.maxAreaSqm === 'number' && Number.isFinite(o.maxAreaSqm) ? o.maxAreaSqm : undefined,
    commercial: commercial
      ? {
          minRetailAreaSqm: commercial.minRetailAreaSqm,
          truckAccessRequired: commercial.truckAccessRequired,
          displayWindowRequired: commercial.displayWindowRequired,
          minWorkRooms: commercial.minWorkRooms,
        }
      : undefined,
  };
}

/** Infer deal preference from CRM client type when not set explicitly. */
export function defaultDealTypeForClientType(type: string): ClientDealPreference {
  if (type === 'buyer' || type === 'investor') return 'sale';
  if (type === 'renter') return 'rent';
  return 'any';
}

export function serializeMatchingPreferences(prefs: ClientMatchingPreferences): Record<string, unknown> {
  return { ...prefs, schemaVersion: CLIENT_MATCHING_PREFS_SCHEMA };
}