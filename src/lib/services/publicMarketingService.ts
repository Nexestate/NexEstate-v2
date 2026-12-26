import type { MarketingVideoRole } from '../marketingVideoRules';
import { MARKETING_SIGNED_URL_TTL_SECONDS, MARKETING_VIDEO_BUCKET } from '../marketingVideoRules';
import { resolveMarketingStorageUrl } from './marketingMediaUrls';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

const IMAGE_BUCKET = 'marketing-listing-images';

export type PublicMarketingListing = {
  id: string;
  listing_type: 'sale' | 'rent';
  title: string;
  description: string | null;
  city: string | null;
  address: string | null;
  region: string | null;
  neighborhood: string | null;
  area_sqm: number | null;
  floor: number | null;
  asking_price: number | null;
  cover_image_path: string | null;
  published_at: string | null;
  broker_display_name?: string | null;
  broker_user_id?: string | null;
  attributes: Record<string, unknown> | null;
};

const SIGNED_TTL = MARKETING_SIGNED_URL_TTL_SECONDS;

export function mapPublicMarketingListingRow(row: Record<string, unknown>): PublicMarketingListing {
  return {
    id: row.id as string,
    listing_type: row.listing_type as 'sale' | 'rent',
    title: row.title as string,
    description: (row.description as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    region: (row.region as string | null) ?? null,
    neighborhood: (row.neighborhood as string | null) ?? null,
    area_sqm: row.area_sqm != null ? Number(row.area_sqm) : null,
    floor: row.floor != null ? Number(row.floor) : null,
    asking_price: row.asking_price != null ? Number(row.asking_price) : null,
    cover_image_path: (row.cover_image_path as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    broker_display_name: (row.broker_display_name as string | null) ?? null,
    broker_user_id: (row.broker_user_id as string | null) ?? null,
    attributes: (row.attributes as Record<string, unknown> | null) ?? null,
  };
}

export type PublicMarketingVideo = {
  id: string;
  listing_id: string;
  src: string;
  posterSrc: string | null;
  title: string | null;
  video_role: MarketingVideoRole;
  reel_primary: boolean;
};

export type ReelFeedItem = PublicMarketingListing & {
  video: PublicMarketingVideo;
  broker_name?: string | null;
};

async function coverUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  return resolveMarketingStorageUrl(path, IMAGE_BUCKET, SIGNED_TTL);
}

export async function fetchPublicMarketingListing(
  listingId: string,
): Promise<PublicMarketingListing | null> {
  if (isDemoMode()) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_marketing_listings')
    .select('*')
    .eq('id', listingId)
    .maybeSingle();
  if (error || !data) return null;
  return mapPublicMarketingListingRow(data as Record<string, unknown>);
}

/** Creates a real CRM lead for the listing's broker (deduped per phone for 24h server-side). */
export async function submitMarketingListingLead(input: {
  listingId: string;
  name: string;
  phone: string;
  email?: string;
  message?: string;
}): Promise<void> {
  if (isDemoMode()) return;
  const client = requireSupabase();
  const { error } = await client.rpc('submit_marketing_listing_lead', {
    p_listing_id: input.listingId,
    p_full_name: input.name,
    p_phone: input.phone,
    p_email: input.email || null,
    p_message: input.message || null,
  });
  throwIfError(error);
}

export async function fetchPublicListingImages(
  listingId: string,
): Promise<Array<{ id: string; src: string; sort_order: number }>> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_marketing_listing_images')
    .select('id, storage_path, sort_order')
    .eq('listing_id', listingId)
    .order('sort_order', { ascending: true });
  if (error?.code === '42P01' || error?.code === 'PGRST205') return [];
  throwIfError(error);
  const rows: Array<{ id: string; src: string; sort_order: number }> = [];
  for (const row of data ?? []) {
    const r = row as Record<string, unknown>;
    rows.push({
      id: r.id as string,
      sort_order: Number(r.sort_order ?? 0),
      src: await resolveMarketingStorageUrl(r.storage_path as string, IMAGE_BUCKET, SIGNED_TTL),
    });
  }
  return rows;
}

export async function fetchPublicListingVideos(listingId: string): Promise<PublicMarketingVideo[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('public_marketing_listing_videos')
    .select('*')
    .eq('listing_id', listingId)
    .order('sort_order', { ascending: true });
  if (error?.code === '42P01' || error?.code === 'PGRST205') return [];
  throwIfError(error);
  const out: PublicMarketingVideo[] = [];
  for (const row of data ?? []) {
    const r = row as Record<string, unknown>;
    const storagePath = r.storage_path as string;
    const poster = (r.poster_storage_path as string | null) ?? null;
    out.push({
      id: r.id as string,
      listing_id: r.listing_id as string,
      src: await resolveMarketingStorageUrl(storagePath, MARKETING_VIDEO_BUCKET, SIGNED_TTL),
      posterSrc: poster
        ? await resolveMarketingStorageUrl(poster, MARKETING_VIDEO_BUCKET, SIGNED_TTL)
        : null,
      title: (r.title as string | null) ?? null,
      video_role: r.video_role as MarketingVideoRole,
      reel_primary: Boolean(r.reel_primary),
    });
  }
  return out;
}

/** Newest published listings scanned for a reel; bounded so the `in` filter stays a short URL. */
const REELS_CANDIDATE_LISTINGS = 100;

export async function fetchPublicReelsFeed(limit = 24): Promise<ReelFeedItem[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data: listings, error: lErr } = await client
    .from('public_marketing_listings')
    .select('*')
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(REELS_CANDIDATE_LISTINGS);
  throwIfError(lErr);
  if (!listings?.length) return [];

  const { data: videos, error } = await client
    .from('public_marketing_listing_videos')
    .select('*')
    .in(
      'listing_id',
      listings.map((l) => (l as { id: string }).id),
    )
    .or('reel_primary.eq.true,video_role.eq.vertical')
    .order('reel_primary', { ascending: false })
    .order('sort_order', { ascending: true });
  if (error || !videos?.length) return [];

  const reelByListing = new Map<string, Record<string, unknown>>();
  for (const raw of videos) {
    const v = raw as Record<string, unknown>;
    if (!reelByListing.has(v.listing_id as string)) reelByListing.set(v.listing_id as string, v);
  }

  const items: ReelFeedItem[] = [];
  for (const row of listings) {
    if (items.length >= limit) break;
    const listing = mapPublicMarketingListingRow(row as Record<string, unknown>);
    const v = reelByListing.get(listing.id);
    if (!v) continue;
    const storagePath = v.storage_path as string;
    const poster = (v.poster_storage_path as string | null) ?? null;
    const posterSrc =
      poster != null
        ? await resolveMarketingStorageUrl(poster, MARKETING_VIDEO_BUCKET, SIGNED_TTL)
        : await coverUrl(listing.cover_image_path);
    items.push({
      ...listing,
      broker_name: listing.broker_display_name ?? null,
      video: {
        id: v.id as string,
        listing_id: v.listing_id as string,
        src: await resolveMarketingStorageUrl(storagePath, MARKETING_VIDEO_BUCKET, SIGNED_TTL),
        posterSrc,
        title: (v.title as string | null) ?? listing.title,
        video_role: v.video_role as MarketingVideoRole,
        reel_primary: Boolean(v.reel_primary),
      },
    });
  }
  return items;
}