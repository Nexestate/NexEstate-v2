import type { PropertyUnit } from '../../types/domain';
import {
  isMarketingListingsDbEnabled,
  MARKETING_LISTING_IMAGES_BUCKET,
  type MarketingListingImageRow,
  type MarketingListingLifecycle,
  type MarketingListingRow,
  type MarketingListingType,
  type PublicMarketingListingRow,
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
  | 'unit_has_active_lease'
  | 'unit_required'
  | 'title_required'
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

const DB_PUBLISH_ERRORS: Record<string, PublishBlockReason> = {
  marketing_listing_unit_not_available: 'unit_occupied',
  marketing_listing_unit_has_active_lease: 'unit_has_active_lease',
  marketing_listing_unit_required: 'unit_required',
  marketing_listing_title_required: 'title_required',
  marketing_listings_one_published_per_unit: 'duplicate_published',
};

export const PUBLISH_BLOCK_MESSAGES: Record<PublishBlockReason, string> = {
  unit_occupied: 'היחידה אינה פנויה — לא ניתן לפרסם.',
  unit_maintenance: 'היחידה בתחזוקה — לא ניתן לפרסם.',
  unit_reserved: 'היחידה שמורה — לא ניתן לפרסם.',
  unit_has_active_lease: 'קיים חוזה פעיל ליחידה — לא ניתן לפרסם.',
  unit_required: 'מודעה חייבת להיות משויכת ליחידה.',
  title_required: 'נדרשת כותרת מודעה (3 תווים לפחות).',
  duplicate_published: 'כבר קיימת מודעה מפורסמת ליחידה זו.',
  db_disabled: 'מנגנון המודעות אינו פעיל בסביבה זו.',
};

function mapPublishError(error: { message: string }): PublishBlockReason | null {
  for (const [needle, reason] of Object.entries(DB_PUBLISH_ERRORS)) {
    if (error.message.includes(needle)) return reason;
  }
  return null;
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
  if (!row?.unit_id) return { blocked: 'unit_required' };
  if (hasPublishedListingForUnit(existingForProperty, row.unit_id, row.listing_type)) {
    return { blocked: 'duplicate_published' };
  }
  if (useLocalStore) {
    const updated = await updateMarketingListing(id, { lifecycleStatus: 'published' });
    const withPublishedAt = { ...updated, published_at: new Date().toISOString() };
    const idx = demoStore.findIndex((l) => l.id === id);
    if (idx >= 0) demoStore[idx] = withPublishedAt;
    return { row: withPublishedAt };
  }
  // Server trigger re-validates unit availability, active lease and duplicates.
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listings')
    .update({ lifecycle_status: 'published' })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    const reason = mapPublishError(error);
    if (reason) return { blocked: reason };
    throwIfError(error);
  }
  return { row: data as MarketingListingRow };
}

/** Existing non-removed listing for a unit — reopen instead of creating a duplicate draft. */
export async function findOpenListingForUnit(
  propertyId: string,
  unitId: string,
): Promise<MarketingListingRow | null> {
  const rows = await fetchMarketingListingsForProperty(propertyId);
  return (
    rows.find(
      (r) =>
        r.unit_id === unitId &&
        r.listing_type === 'rent' &&
        r.lifecycle_status !== 'removed' &&
        r.lifecycle_status !== 'rented' &&
        r.lifecycle_status !== 'sold',
    ) ?? null
  );
}

export async function setMarketingListingLifecycle(
  id: string,
  lifecycle: MarketingListingLifecycle,
): Promise<MarketingListingRow> {
  return updateMarketingListing(id, { lifecycleStatus: lifecycle });
}


function requireListingsDb(): void {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) {
    throw new ServiceError('מנגנון המודעות דורש Supabase ו-VITE_ENABLE_MARKETING_LISTINGS_DB=true', 'MARKETING_DB_DISABLED');
  }
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export async function fetchMarketingListingImages(listingId: string): Promise<MarketingListingImageRow[]> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketing_listing_images')
    .select('id, listing_id, storage_path, sort_order')
    .eq('listing_id', listingId)
    .order('sort_order', { ascending: true });
  throwIfError(error);
  return (data ?? []) as MarketingListingImageRow[];
}

/** Gallery upload; first image (or `asCover`) becomes the cover. Path is `<listingId>/<uuid>.<ext>`. */
export async function uploadMarketingListingImage(
  listingId: string,
  file: File,
  options: { asCover?: boolean } = {},
): Promise<MarketingListingImageRow> {
  requireListingsDb();
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new ServiceError('ניתן להעלות JPG, PNG או WEBP בלבד', 'MARKETING_IMAGE_TYPE');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ServiceError('גודל תמונה מקסימלי 8MB', 'MARKETING_IMAGE_SIZE');
  }
  const client = requireSupabase();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${listingId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await client.storage
    .from(MARKETING_LISTING_IMAGES_BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type });
  if (upErr) throw new ServiceError(upErr.message, 'MARKETING_IMAGE_UPLOAD');

  const existing = await fetchMarketingListingImages(listingId);
  const { data, error } = await client
    .from('marketing_listing_images')
    .insert({ listing_id: listingId, storage_path: path, sort_order: existing.length })
    .select('id, listing_id, storage_path, sort_order')
    .single();
  if (error) {
    await client.storage.from(MARKETING_LISTING_IMAGES_BUCKET).remove([path]);
    throwIfError(error);
  }
  if (options.asCover || existing.length === 0) {
    await setMarketingListingCover(listingId, path);
  }
  return data as MarketingListingImageRow;
}

export async function setMarketingListingCover(listingId: string, storagePath: string | null): Promise<void> {
  requireListingsDb();
  const client = requireSupabase();
  const { error } = await client
    .from('marketing_listings')
    .update({ cover_image_path: storagePath })
    .eq('id', listingId);
  throwIfError(error);
}

export async function deleteMarketingListingImage(
  image: MarketingListingImageRow,
  currentCover: string | null,
): Promise<void> {
  requireListingsDb();
  const client = requireSupabase();
  const { error } = await client.from('marketing_listing_images').delete().eq('id', image.id);
  throwIfError(error);
  await client.storage.from(MARKETING_LISTING_IMAGES_BUCKET).remove([image.storage_path]);
  if (currentCover === image.storage_path) {
    const rest = await fetchMarketingListingImages(image.listing_id);
    await setMarketingListingCover(image.listing_id, rest[0]?.storage_path ?? null);
  }
}

/** Short-lived signed URLs; storage policy only allows published listings (or managers). */
export async function signMarketingImagePaths(paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0 || isDemoMode() || !isMarketingListingsDbEnabled()) return {};
  const client = requireSupabase();
  const { data, error } = await client.storage
    .from(MARKETING_LISTING_IMAGES_BUCKET)
    .createSignedUrls(unique, expiresIn);
  if (error) return {};
  const out: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  }
  return out;
}

export type PublicListingFilters = {
  q?: string;
  city?: string;
  listingType?: MarketingListingType;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
};

/** Public search via `public_marketing_listings` view — never the base table. */
export async function fetchPublicMarketingListings(
  filters: PublicListingFilters = {},
): Promise<PublicMarketingListingRow[]> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) return [];
  const client = requireSupabase();
  let query = client.from('public_marketing_listings').select('*');
  if (filters.listingType) query = query.eq('listing_type', filters.listingType);
  if (filters.city?.trim()) query = query.ilike('city', `%${filters.city.trim()}%`);
  if (filters.minPrice != null) query = query.gte('asking_price', filters.minPrice);
  if (filters.maxPrice != null) query = query.lte('asking_price', filters.maxPrice);
  if (filters.minArea != null) query = query.gte('area_sqm', filters.minArea);
  if (filters.q?.trim()) {
    const q = filters.q.trim().replace(/[%,()]/g, ' ');
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,address.ilike.%${q}%`);
  }
  const { data, error } = await query.order('published_at', { ascending: false }).limit(60);
  throwIfError(error);
  return (data ?? []) as PublicMarketingListingRow[];
}

export async function fetchPublicMarketingListing(
  id: string,
): Promise<{ listing: PublicMarketingListingRow; images: MarketingListingImageRow[] } | null> {
  if (isDemoMode() || !isMarketingListingsDbEnabled()) return null;
  const client = requireSupabase();
  const { data, error } = await client.from('public_marketing_listings').select('*').eq('id', id).maybeSingle();
  throwIfError(error);
  if (!data) return null;
  const { data: images, error: imgErr } = await client
    .from('public_marketing_listing_images')
    .select('id, listing_id, storage_path, sort_order')
    .eq('listing_id', id)
    .order('sort_order', { ascending: true });
  throwIfError(imgErr);
  return {
    listing: data as PublicMarketingListingRow,
    images: (images ?? []) as MarketingListingImageRow[],
  };
}

const LEAD_ERROR_MESSAGES: Record<string, string> = {
  listing_not_available: 'המודעה אינה זמינה עוד.',
  invalid_name: 'נא להזין שם מלא.',
  invalid_phone: 'נא להזין מספר טלפון תקין.',
  invalid_email: 'כתובת אימייל אינה תקינה.',
  rate_limited: 'התקבלו פניות רבות למודעה זו. נסו שוב בעוד מספר דקות.',
};

/** Anonymous lead intake via RPC — dedupes same phone per listing within 24h server-side. */
export async function submitPublicListingLead(input: {
  listingId: string;
  fullName: string;
  phone: string;
  email?: string;
  message?: string;
}): Promise<string> {
  requireListingsDb();
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_marketing_listing_lead', {
    p_listing_id: input.listingId,
    p_full_name: input.fullName,
    p_phone: input.phone,
    p_email: input.email ?? null,
    p_message: input.message ?? null,
  });
  if (error) {
    const key = Object.keys(LEAD_ERROR_MESSAGES).find((k) => error.message.includes(k));
    throw new ServiceError(key ? LEAD_ERROR_MESSAGES[key] : 'לא ניתן לשלוח את הפנייה כעת.', key ?? error.code);
  }
  return data as string;
}

export function resetDemoMarketingListingsStore() {
  demoStore.length = 0;
}
