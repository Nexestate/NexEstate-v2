import {
  coerceMarketingAttributes,
  emptyMarketingAttributes,
  type MarketingListingAttributes,
} from '../marketingListingAttributes';
import { resolveMarketingStorageUrl } from './marketingMediaUrls';
import { fetchMarketingListingVideos } from './marketingListingVideoService';
import { MARKETING_VIDEO_BUCKET } from '../marketingVideoRules';
import type { PropertyFormValues } from '../../components/property/PropertyFormModal';
import type { PropertyImageUploaderValue } from '../../components/ui/PropertyImageUploader';
import type { PropertyVideoUploaderValue } from '../../components/property/PropertyVideoUploader';
import type { LocalMarketingVideo } from '../../components/property/PropertyVideoUploader';
import { marketingSubtypeToPropertyKind } from '../marketingSubtypeMap';
import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

const IMAGE_BUCKET = 'marketing-listing-images';

export type MarketingWizardEditBundle = {
  propertyId: string;
  listingId: string;
  unitId: string | null;
  form: PropertyFormValues;
  marketingAttributes: MarketingListingAttributes;
  region: string;
  neighborhood: string;
  gallery: PropertyImageUploaderValue;
  existingImageIds: string[];
  videos: PropertyVideoUploaderValue;
};

export async function fetchMarketingWizardEditBundle(listingId: string): Promise<MarketingWizardEditBundle> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { cleanupFailedMarketingListingVideos } = await import('./marketingListingVideoService');
  await cleanupFailedMarketingListingVideos(listingId);
  const client = requireSupabase();
  const { data: listing, error: lErr } = await client
    .from('marketing_listings')
    .select('*')
    .eq('id', listingId)
    .single();
  throwIfError(lErr);
  const row = listing as Record<string, unknown>;
  const propertyId = row.property_id as string;
  const { data: prop, error: pErr } = await client.from('properties').select('*').eq('id', propertyId).single();
  throwIfError(pErr);
  const p = prop as Record<string, unknown>;

  const attrs =
    coerceMarketingAttributes(row.attributes) ?? emptyMarketingAttributes('apartment');
  const subtype = attrs.subtype;
  const status = row.listing_type === 'rent' ? 'for_rent' : 'for_sale';

  const form: PropertyFormValues = {
    title: (row.title as string) ?? (p.title as string),
    kind: marketingSubtypeToPropertyKind(subtype),
    status,
    visibility: (p.visibility as PropertyFormValues['visibility']) ?? 'private',
    price: row.asking_price != null ? String(row.asking_price) : String(p.price ?? ''),
    city: (row.marketing_city as string) ?? (p.city as string) ?? '',
    address: (p.address as string) ?? '',
    rooms: attrs.rooms != null ? String(attrs.rooms) : p.rooms != null ? String(p.rooms) : '',
    bathrooms: attrs.bathrooms != null ? String(attrs.bathrooms) : '',
    area_sqm: attrs.builtAreaSqm != null ? String(attrs.builtAreaSqm) : '',
    floor: attrs.floor != null ? String(attrs.floor) : '',
    total_floors: attrs.totalFloors != null ? String(attrs.totalFloors) : '',
    parking_spots: attrs.parkingSpots != null ? String(attrs.parkingSpots) : '',
    year_built: attrs.yearBuilt != null ? String(attrs.yearBuilt) : '',
    lat: '',
    lng: '',
    description: (row.description as string) ?? (p.description as string) ?? '',
    featured: Boolean(p.featured),
  };

  const { data: imgRows, error: iErr } = await client
    .from('marketing_listing_images')
    .select('id, storage_path, sort_order')
    .eq('listing_id', listingId)
    .order('sort_order', { ascending: true });
  throwIfError(iErr);

  const galleryItems: PropertyImageUploaderValue['items'] = [];
  const existingImageIds: string[] = [];
  for (const img of imgRows ?? []) {
    const r = img as { id: string; storage_path: string };
    existingImageIds.push(r.id);
    const url = await resolveMarketingStorageUrl(r.storage_path, IMAGE_BUCKET, 3600);
    galleryItems.push({
      id: `remote-img-${r.id}`,
      remoteId: r.id,
      file: new File([], 'existing.jpg'),
      previewUrl: url,
      status: 'pending',
    });
  }

  const videos: PropertyVideoUploaderValue = { items: [], primaryIndex: 0 };
  const remoteVideos = await fetchMarketingListingVideos(listingId);
  let primaryIndex = 0;
  for (let i = 0; i < remoteVideos.length; i++) {
    const v = remoteVideos[i]!;
    if (v.video_role === 'primary') primaryIndex = i;
    const previewUrl = await resolveMarketingStorageUrl(v.storage_path, MARKETING_VIDEO_BUCKET);
    const item: LocalMarketingVideo = {
      id: `remote-${v.id}`,
      remoteId: v.id,
      previewUrl,
      title: v.title ?? '',
      description: v.description ?? '',
      videoRole: v.video_role,
      reelPrimary: v.reel_primary,
      status: v.status === 'ready' ? 'ready' : 'error',
      error: v.error_message ?? undefined,
    };
    videos.items.push(item);
  }
  videos.primaryIndex = primaryIndex;

  return {
    propertyId,
    listingId,
    unitId: (row.unit_id as string | null) ?? null,
    form,
    marketingAttributes: { ...attrs, subtype },
    region: (row.marketing_region as string) ?? '',
    neighborhood: (row.marketing_neighborhood as string) ?? '',
    gallery: { items: galleryItems, primaryIndex: 0 },
    existingImageIds,
    videos,
  };
}

export async function fetchMarketingListingIdForProperty(
  propertyId: string,
  listingType: 'sale' | 'rent',
): Promise<string | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const { data } = await client
    .from('marketing_listings')
    .select('id')
    .eq('property_id', propertyId)
    .eq('listing_type', listingType)
    .not('lifecycle_status', 'eq', 'removed')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}