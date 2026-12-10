import type { PropertyUnit, PropertyWithUnits } from '../../types/domain';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type MarketingLifecycleStatus =
  | 'draft'
  | 'ready'
  | 'published'
  | 'paused'
  | 'removed'
  | 'sold'
  | 'rented';

export type MarketingListingRow = {
  id: string;
  property_id: string;
  unit_id: string | null;
  listing_type: 'sale' | 'rent';
  lifecycle_status: MarketingLifecycleStatus;
  title: string;
  description: string | null;
  marketing_city: string | null;
  marketing_address: string | null;
  marketing_area_sqm: number | null;
  marketing_floor: number | null;
  asking_price: number | null;
  available_from: string | null;
  published_at: string | null;
  updated_at: string;
};

export type UnitMarketingDraftInput = {
  property: Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;
  unit: PropertyUnit;
  listingType?: 'rent' | 'sale';
  title: string;
  description: string;
  askPrice: number | null;
  availableFrom: string | null;
  lifecycleStatus: MarketingLifecycleStatus;
};

const BUCKET = 'marketing-listing-images';

function mapRow(row: Record<string, unknown>): MarketingListingRow {
  return {
    id: row.id as string,
    property_id: row.property_id as string,
    unit_id: (row.unit_id as string | null) ?? null,
    listing_type: row.listing_type as 'sale' | 'rent',
    lifecycle_status: row.lifecycle_status as MarketingLifecycleStatus,
    title: row.title as string,
    description: (row.description as string | null) ?? null,
    marketing_city: (row.marketing_city as string | null) ?? null,
    marketing_address: (row.marketing_address as string | null) ?? null,
    marketing_area_sqm: (row.marketing_area_sqm as number | null) ?? null,
    marketing_floor: (row.marketing_floor as number | null) ?? null,
    asking_price: (row.asking_price as number | null) ?? null,
    available_from: (row.available_from as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    updated_at: row.updated_at as string,
  };
}

export function useMarketingListingsDb(): boolean {
  return !isDemoMode();
}

export async function fetchUnitMarketingListing(
  propertyId: string,
  unitId: string,
  listingType: 'rent' | 'sale' = 'rent',
): Promise<MarketingListingRow | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .select('*')
    .eq('property_id', propertyId)
    .eq('unit_id', unitId)
    .eq('listing_type', listingType)
    .not('lifecycle_status', 'eq', 'removed')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error?.code === '42P01' || error?.code === 'PGRST205') {
    throw new ServiceError('טבלת שיווק לא הופעלה בפרויקט — פנו למנהל המערכת', 'SCHEMA_MISSING');
  }
  throwIfError(error);
  return data ? mapRow(data as Record<string, unknown>) : null;
}

export async function upsertUnitMarketingListing(input: UnitMarketingDraftInput): Promise<MarketingListingRow> {
  if (isDemoMode()) {
    throw new ServiceError('שמירת מודעה אינה זמינה במצב דמו', 'DEMO');
  }
  const client = requireSupabase();
  const listingType = input.listingType ?? 'rent';
  const existing = await fetchUnitMarketingListing(input.property.id, input.unit.id, listingType);

  const payload = {
    property_id: input.property.id,
    unit_id: input.unit.id,
    listing_type: listingType,
    lifecycle_status: input.lifecycleStatus,
    title: input.title.trim(),
    description: input.description.trim() || null,
    marketing_city: input.property.city ?? null,
    marketing_address: input.property.address ?? null,
    marketing_area_sqm: input.unit.area_sqm ?? null,
    marketing_floor: input.unit.floor ?? null,
    asking_price: input.askPrice,
    available_from: input.availableFrom,
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    const { data, error } = await client
      .from('marketing_listings')
      .update(payload)
      .eq('id', existing.id)
      .select('*')
      .single();
    throwIfError(error);
    return mapRow(data as Record<string, unknown>);
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new ServiceError('יש להתחבר מחדש כדי לשמור את המודעה.', 'AUTH');
  const { data, error } = await client
    .from('marketing_listings')
    .insert({ ...payload, created_by: user.id })
    .select('*')
    .single();
  throwIfError(error);
  return mapRow(data as Record<string, unknown>);
}

export async function setMarketingListingLifecycle(
  listingId: string,
  lifecycleStatus: MarketingLifecycleStatus,
): Promise<MarketingListingRow> {
  if (isDemoMode()) throw new ServiceError('DEMO', 'DEMO');
  const client = requireSupabase();
  if (lifecycleStatus === 'removed') {
    const { revokeMarketingListingVideos } = await import('./marketingListingVideoService');
    await revokeMarketingListingVideos(listingId);
  }
  const { data, error } = await client
    .from('marketing_listings')
    .update({ lifecycle_status: lifecycleStatus, updated_at: new Date().toISOString() })
    .eq('id', listingId)
    .select('*')
    .single();
  throwIfError(error);
  return mapRow(data as Record<string, unknown>);
}

export async function upsertPropertyMarketingListing(input: {
  propertyId: string;
  unitId?: string | null;
  listingType: 'sale' | 'rent';
  title: string;
  description: string;
  askPrice: number | null;
  lifecycleStatus: MarketingLifecycleStatus;
  city?: string | null;
  address?: string | null;
  region?: string | null;
  neighborhood?: string | null;
  marketingAreaSqm?: number | null;
  marketingFloor?: number | null;
  vatMode?: 'including' | 'excluding' | 'exempt' | null;
  availableFrom?: string | null;
  attributes?: Record<string, unknown>;
}): Promise<MarketingListingRow> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const client = requireSupabase();
  const unitId = input.unitId ?? null;
  let findQuery = client
    .from('marketing_listings')
    .select('*')
    .eq('property_id', input.propertyId)
    .eq('listing_type', input.listingType)
    .not('lifecycle_status', 'eq', 'removed');
  if (unitId) findQuery = findQuery.eq('unit_id', unitId);
  else findQuery = findQuery.is('unit_id', null);
  const { data: existing } = await findQuery.maybeSingle();

  const payload = {
    property_id: input.propertyId,
    unit_id: unitId,
    listing_type: input.listingType,
    lifecycle_status: input.lifecycleStatus,
    title: input.title.trim(),
    description: input.description.trim() || null,
    marketing_city: input.city ?? null,
    marketing_address: input.address ?? null,
    marketing_region: input.region ?? null,
    marketing_neighborhood: input.neighborhood ?? null,
    marketing_area_sqm: input.marketingAreaSqm ?? null,
    marketing_floor: input.marketingFloor ?? null,
    asking_price: input.askPrice,
    vat_mode: input.vatMode ?? null,
    available_from: input.availableFrom ?? null,
    attributes: input.attributes ?? {},
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    const { data, error } = await client
      .from('marketing_listings')
      .update(payload)
      .eq('id', existing.id)
      .select('*')
      .single();
    throwIfError(error);
    return mapRow(data as Record<string, unknown>);
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new ServiceError('יש להתחבר מחדש כדי לשמור את המודעה.', 'AUTH');
  const { data, error } = await client
    .from('marketing_listings')
    .insert({ ...payload, created_by: user.id })
    .select('*')
    .single();
  throwIfError(error);
  return mapRow(data as Record<string, unknown>);
}

/** יחידה ראשית לפרסום מודעה (נדרש ע"י marketing_listings_guard). */
export async function ensurePrimaryMarketingUnit(propertyId: string): Promise<string> {
  if (isDemoMode()) return 'demo-unit';
  const client = requireSupabase();
  const { data: prop, error: propErr } = await client
    .from('properties')
    .select('broker_id')
    .eq('id', propertyId)
    .single();
  throwIfError(propErr);
  const brokerId = (prop as { broker_id: string | null } | null)?.broker_id ?? null;

  const { data: existing, error: findErr } = await client
    .from('property_units')
    .select('id, unit_status')
    .eq('property_id', propertyId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  throwIfError(findErr);
  if (existing && (existing as { unit_status: string }).unit_status === 'available') {
    return (existing as { id: string }).id;
  }
  const { data, error } = await client
    .from('property_units')
    .insert({
      property_id: propertyId,
      unit_number: 'ראשי',
      unit_status: 'available',
      broker_id: brokerId,
    })
    .select('id')
    .single();
  throwIfError(error);
  return (data as { id: string }).id;
}

export async function uploadMarketingListingImage(
  listingId: string,
  file: File,
  sortOrder = 0,
): Promise<string> {
  if (isDemoMode()) throw new ServiceError('DEMO', 'DEMO');
  const client = requireSupabase();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${listingId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await client.storage.from(BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || 'image/jpeg',
  });
  throwIfError(upErr);
  const { error: rowErr } = await client.from('marketing_listing_images').insert({
    listing_id: listingId,
    storage_path: path,
    sort_order: sortOrder,
  });
  throwIfError(rowErr);
  const { data } = client.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export function marketingListingUi(
  row: MarketingListingRow | null,
): { statusLabel: string | null; buttonLabel: string } {
  if (!row) return { statusLabel: null, buttonLabel: 'שיווק היחידה' };
  switch (row.lifecycle_status) {
    case 'draft':
      return { statusLabel: 'טיוטה', buttonLabel: 'המשך עריכת טיוטה' };
    case 'ready':
      return { statusLabel: 'מוכנה לפרסום', buttonLabel: 'עריכת מודעה' };
    case 'paused':
      return { statusLabel: 'מושהית', buttonLabel: 'המשך עריכת מודעה' };
    case 'published':
      return { statusLabel: 'מפורסמת', buttonLabel: 'עריכת מודעה' };
    default:
      return { statusLabel: row.lifecycle_status, buttonLabel: 'עריכת מודעה' };
  }
}