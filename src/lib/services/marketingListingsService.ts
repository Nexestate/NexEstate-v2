import type { PropertyUnit } from '../../types/domain';
import {
  isMarketingListingsDbEnabled,
  type MarketingListingLifecycle,
  type MarketingListingRow,
  type MarketingListingType,
} from '../marketingListingsSchema';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type MarketingListingInput = {
  propertyId: string;
  unitId: string | null;
  listingType: MarketingListingType;
  title: string;
  description?: string;
  marketingCity?: string;
  marketingAddress?: string;
  marketingAreaSqm?: number;
  marketingFloor?: number;
  askingPrice?: number;
  vatMode?: 'including' | 'excluding' | 'exempt';
  availableFrom?: string;
};

export type PublishBlockReason =
  | 'unit_occupied'
  | 'unit_maintenance'
  | 'unit_reserved'
  | 'duplicate_published'
  | 'db_disabled';

const demoStore: MarketingListingRow[] = [];

function assertRentHasUnit(input: MarketingListingInput) {
  if (input.listingType === 'rent' && !input.unitId) {
    throw new ServiceError('יחידה נדרשת למודעת השכרה');
  }
}

export function unitAllowsMarketingPublish(unit: Pick<PropertyUnit, 'unit_status'>): {
  ok: boolean;
  reason?: PublishBlockReason;
} {
  if (unit.unit_status === 'available') return { ok: true };
  if (unit.unit_status === 'occupied') return { ok: false, reason: 'unit_occupied' };
  if (unit.unit_status === 'maintenance') return { ok: false, reason: 'unit_maintenance' };
  if (unit.unit_status === 'reserved') return { ok: false, reason: 'unit_reserved' };
  return { ok: false, reason: 'unit_occupied' };
}

export function hasPublishedListingForUnit(
  listings: MarketingListingRow[],
  unitId: string,
  listingType: MarketingListingType,
): boolean {
  return listings.some(
    (l) =>
      l.unit_id === unitId &&
      l.listing_type === listingType &&
      l.lifecycle_status === 'published',
  );
}

function rowFromInput(id: string, input: MarketingListingInput): MarketingListingRow {
  return {
    id,
    property_id: input.propertyId,
    unit_id: input.unitId,
    listing_type: input.listingType,
    lifecycle_status: 'draft',
    title: input.title,
    description: input.description ?? null,
    marketing_city: input.marketingCity ?? null,
    marketing_address: input.marketingAddress ?? null,
    marketing_area_sqm: input.marketingAreaSqm ?? null,
    marketing_floor: input.marketingFloor ?? null,
    asking_price: input.askingPrice ?? null,
    vat_mode: input.vatMode ?? null,
    available_from: input.availableFrom ?? null,
    contact_profile_id: null,
    cover_image_path: null,
    published_at: null,
  };
}

export async function fetchAllMarketingListings(): Promise<MarketingListingRow[]> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) {
    return [...demoStore];
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .select('*')
    .order('updated_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as MarketingListingRow[];
}

export async function fetchMarketingListingsForProperty(
  propertyId: string,
): Promise<MarketingListingRow[]> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) {
    return demoStore.filter((l) => l.property_id === propertyId);
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .select('*')
    .eq('property_id', propertyId)
    .order('updated_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as MarketingListingRow[];
}

export async function createMarketingListingDraft(
  input: MarketingListingInput,
): Promise<MarketingListingRow> {
  assertRentHasUnit(input);
  if (isDemoMode() || !isMarketingListingsDbEnabled()) {
    const row = rowFromInput(`demo-ml-${Date.now()}`, input);
    demoStore.unshift(row);
    return row;
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .insert({
      property_id: input.propertyId,
      unit_id: input.unitId,
      listing_type: input.listingType,
      lifecycle_status: 'draft',
      title: input.title,
      description: input.description ?? null,
      marketing_city: input.marketingCity ?? null,
      marketing_address: input.marketingAddress ?? null,
      marketing_area_sqm: input.marketingAreaSqm ?? null,
      marketing_floor: input.marketingFloor ?? null,
      asking_price: input.askingPrice ?? null,
      vat_mode: input.vatMode ?? null,
      available_from: input.availableFrom ?? null,
    })
    .select('*')
    .single();
  throwIfError(error);
  return data as MarketingListingRow;
}

export async function updateMarketingListing(
  id: string,
  patch: Partial<MarketingListingInput> & { lifecycleStatus?: MarketingListingLifecycle },
): Promise<MarketingListingRow> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) {
    const idx = demoStore.findIndex((l) => l.id === id);
    if (idx < 0) throw new ServiceError('מודעה לא נמצאה');
    const prev = demoStore[idx];
    const next: MarketingListingRow = {
      ...prev,
      title: patch.title ?? prev.title,
      description: patch.description ?? prev.description,
      marketing_city: patch.marketingCity ?? prev.marketing_city,
      marketing_address: patch.marketingAddress ?? prev.marketing_address,
      marketing_area_sqm: patch.marketingAreaSqm ?? prev.marketing_area_sqm,
      marketing_floor: patch.marketingFloor ?? prev.marketing_floor,
      asking_price: patch.askingPrice ?? prev.asking_price,
      vat_mode: patch.vatMode ?? prev.vat_mode,
      available_from: patch.availableFrom ?? prev.available_from,
      lifecycle_status: patch.lifecycleStatus ?? prev.lifecycle_status,
    };
    demoStore[idx] = next;
    return next;
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .update({
      title: patch.title,
      description: patch.description,
      marketing_city: patch.marketingCity,
      marketing_address: patch.marketingAddress,
      marketing_area_sqm: patch.marketingAreaSqm,
      marketing_floor: patch.marketingFloor,
      asking_price: patch.askingPrice,
      vat_mode: patch.vatMode,
      available_from: patch.availableFrom,
      lifecycle_status: patch.lifecycleStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return data as MarketingListingRow;
}

export async function publishMarketingListing(
  id: string,
  unit: Pick<PropertyUnit, 'id' | 'unit_status'>,
  existingForProperty: MarketingListingRow[],
): Promise<{ row: MarketingListingRow } | { blocked: PublishBlockReason }> {
  const useLocalStore = isDemoMode() || !isMarketingListingsDbEnabled();
  const allow = unitAllowsMarketingPublish(unit);
  if (!allow.ok) return { blocked: allow.reason! };
  const row = existingForProperty.find((l) => l.id === id);
  if (!row?.unit_id) return { blocked: 'unit_occupied' };
  if (hasPublishedListingForUnit(existingForProperty, row.unit_id, row.listing_type)) {
    return { blocked: 'duplicate_published' };
  }
  const updated = await updateMarketingListing(id, { lifecycleStatus: 'published' });
  const withPublishedAt = { ...updated, published_at: new Date().toISOString() };
  if (useLocalStore) {
    const idx = demoStore.findIndex((l) => l.id === id);
    if (idx >= 0) demoStore[idx] = withPublishedAt;
    return { row: withPublishedAt };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .update({ lifecycle_status: 'published', published_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return { row: data as MarketingListingRow };
}

export async function setMarketingListingLifecycle(
  id: string,
  lifecycle: MarketingListingLifecycle,
): Promise<MarketingListingRow> {
  return updateMarketingListing(id, { lifecycleStatus: lifecycle });
}

/** Demo / isolated QA only — clears in-memory listings. */
export function resetDemoMarketingListingsStore() {
  demoStore.length = 0;
}