import type { PropertyUnit, PropertyWithUnits } from '../types/domain';
import { isMarketingListingsDbEnabled } from './marketingListingsSchema';

/** Unit-listing UI: QA demo build, or `marketing_listings` DB enabled (PR #28, local until approved). */
export function canDraftUnitListing(): boolean {
  return import.meta.env.VITE_QA_DEMO === 'true' || isMarketingListingsDbEnabled();
}

export type UnitListingDraft = {
  propertyId: string;
  propertyTitle: string;
  unitId: string;
  unitNumber: string;
  dealType: 'for_rent' | 'for_sale';
  title: string;
  description: string;
  city: string;
  address: string;
  areaSqm: string;
  floor: string;
  askPrice: string;
  availableFrom: string;
  listingStatus: 'draft' | 'ready';
  updatedAt: string;
};

const STORAGE_KEY = 'nexestate.unitListingDrafts.v1';

function readStore(): Record<string, UnitListingDraft> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, UnitListingDraft>;
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, UnitListingDraft>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function draftKey(propertyId: string, unitId: string, dealType: string): string {
  return `${propertyId}:${unitId}:${dealType}`;
}

export function loadUnitListingDraft(key: string): UnitListingDraft | undefined {
  return readStore()[key];
}

export function saveUnitListingDraft(draft: UnitListingDraft): void {
  const store = readStore();
  store[draftKey(draft.propertyId, draft.unitId, draft.dealType)] = draft;
  writeStore(store);
}

export function hasActiveDraftForUnit(propertyId: string, unitId: string): boolean {
  const store = readStore();
  return Object.values(store).some(
    (d) =>
      d.propertyId === propertyId &&
      d.unitId === unitId &&
      (d.listingStatus === 'draft' || d.listingStatus === 'ready'),
  );
}

export function buildInitialUnitListingDraft(
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>,
  unit: PropertyUnit,
  dealType: 'for_rent' | 'for_sale' = 'for_rent',
): UnitListingDraft {
  return {
    propertyId: property.id,
    propertyTitle: property.title,
    unitId: unit.id,
    unitNumber: unit.unit_number,
    dealType,
    title: `${property.title} · יח׳ ${unit.unit_number}${unit.unit_name ? ` — ${unit.unit_name}` : ''}`,
    description: '',
    city: property.city ?? '',
    address: property.address ?? '',
    areaSqm: unit.area_sqm != null ? String(unit.area_sqm) : '',
    floor: unit.floor != null ? String(unit.floor) : '',
    askPrice: unit.monthly_rent != null ? String(unit.monthly_rent) : '',
    availableFrom: new Date().toISOString().slice(0, 10),
    listingStatus: 'draft',
    updatedAt: new Date().toISOString(),
  };
}