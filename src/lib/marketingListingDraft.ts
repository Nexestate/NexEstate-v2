import type { PropertyUnit, PropertyWithUnits } from '../types/domain';

/** True when unit-listing draft UI is allowed (QA / explicit flag). No DB writes until PR #28. */
export function canDraftUnitListing(): boolean {
  return (
    import.meta.env.VITE_QA_DEMO === 'true' ||
    import.meta.env.VITE_ENABLE_MARKETING_LISTING_DRAFT === 'true'
  );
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
  listingStatus: 'draft' | 'ready' | 'paused' | 'published';
  imageUrls: string[];
  updatedAt: string;
};

export type UnitListingMarketingAction =
  | 'create'
  | 'continue_draft'
  | 'edit'
  | 'pause'
  | 'remove'
  | 'publish_explicit';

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

export function loadUnitListingDraftForUnit(
  propertyId: string,
  unitId: string,
  dealType: 'for_rent' | 'for_sale' = 'for_rent',
): UnitListingDraft | undefined {
  return loadUnitListingDraft(draftKey(propertyId, unitId, dealType));
}

export function hasActiveDraftForUnit(propertyId: string, unitId: string): boolean {
  const d = loadUnitListingDraftForUnit(propertyId, unitId);
  return Boolean(d && d.listingStatus !== 'published');
}

export function removeUnitListingDraft(propertyId: string, unitId: string, dealType = 'for_rent'): void {
  const key = draftKey(propertyId, unitId, dealType);
  const store = readStore();
  delete store[key];
  writeStore(store);
}

export function isUnitAvailableForMarketing(unit: Pick<PropertyUnit, 'unit_status'>): boolean {
  return unit.unit_status === 'available';
}

export function unitListingMarketingUi(
  propertyId: string,
  unitId: string,
): { statusLabel: string | null; buttonLabel: string } {
  const draft = loadUnitListingDraftForUnit(propertyId, unitId);
  if (!draft) return { statusLabel: null, buttonLabel: 'שיווק היחידה' };
  switch (draft.listingStatus) {
    case 'draft':
      return { statusLabel: 'טיוטה', buttonLabel: 'המשך עריכת טיוטה' };
    case 'ready':
      return { statusLabel: 'מוכנה לפרסום', buttonLabel: 'עריכת מודעה' };
    case 'paused':
      return { statusLabel: 'מושהית', buttonLabel: 'המשך עריכת מודעה' };
    case 'published':
      return { statusLabel: 'פורסמה (טיוטה מקומית)', buttonLabel: 'עריכת מודעה' };
    default:
      return { statusLabel: null, buttonLabel: 'שיווק היחידה' };
  }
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
    askPrice: '',
    availableFrom: new Date().toISOString().slice(0, 10),
    listingStatus: 'draft',
    imageUrls: [],
    updatedAt: new Date().toISOString(),
  };
}