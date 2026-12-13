import { fetchBrokerMarketingListingRefs, type BrokerMarketingListingRef } from '../services/marketingListingService';
import { fetchMarketingWizardEditBundle } from '../services/marketingWizardEditService';
import { requireSupabase } from '../services/serviceHelpers';

export type VideoGalleryListing = BrokerMarketingListingRef & {
  title: string;
  city: string | null;
  askingPrice: number | null;
};

export type VideoGalleryImage = {
  id: string;
  previewUrl: string;
  sortOrder: number;
};

export async function fetchVideoStudioListings(brokerId: string): Promise<VideoGalleryListing[]> {
  const refs = await fetchBrokerMarketingListingRefs(brokerId);
  if (refs.length === 0) return [];
  const client = requireSupabase();
  const ids = refs.map((r) => r.id);
  const { data, error } = await client
    .from('marketing_listings')
    .select('id, title, marketing_city, asking_price')
    .in('id', ids);
  if (error) return [];
  const byId = new Map((data ?? []).map((row) => [row.id as string, row]));
  return refs.map((r) => {
    const row = byId.get(r.id);
    return {
      ...r,
      title: String(row?.title ?? 'מודעה'),
      city: (row?.marketing_city as string | null) ?? null,
      askingPrice: row?.asking_price != null ? Number(row.asking_price) : null,
    };
  });
}

export async function fetchVideoStudioGalleryImages(listingId: string): Promise<VideoGalleryImage[]> {
  const bundle = await fetchMarketingWizardEditBundle(listingId);
  return bundle.gallery.items
    .filter((item) => item.previewUrl)
    .map((item, index) => ({
      id: item.remoteId ?? item.id,
      previewUrl: item.previewUrl,
      sortOrder: index,
    }));
}