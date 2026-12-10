import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { MarketingListingMediaGallery } from '../../components/market/MarketingListingMediaGallery';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { recordMarketingListingEvent } from '../../lib/marketingAnalytics';
import {
  fetchPublicListingImages,
  fetchPublicListingVideos,
  fetchPublicMarketingListing,
} from '../../lib/services/publicMarketingService';
import { formatListingPrice } from '../../lib/utils';
import { isMarketingVideoProductEnabled } from '../../lib/productCapabilities';
import { MarketingListingPublicFacts } from '../../components/market/MarketingListingPublicFacts';

export function PublicMarketingListingPage() {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    city: string | null;
    price: string;
    type: string;
    region: string | null;
    neighborhood: string | null;
    listingType: 'sale' | 'rent';
    attributes: Record<string, unknown> | null;
    areaSqm: number | null;
    floor: number | null;
  } | null>(null);
  const [images, setImages] = useState<{ id: string; src: string }[]>([]);
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof fetchPublicListingVideos>>>([]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    void (async () => {
      let listing: Awaited<ReturnType<typeof fetchPublicMarketingListing>> = null;
      try {
        listing = await fetchPublicMarketingListing(id);
      } catch {
        listing = null;
      }
      if (!listing) {
        setLoading(false);
        return;
      }
      setTitle(listing.title);
      setDescription(listing.description);
      setMeta({
        city: listing.city,
        price: formatListingPrice(listing.asking_price, {
          perMonth: listing.listing_type === 'rent',
        }),
        type: listing.listing_type === 'rent' ? 'השכרה' : 'מכירה',
        region: listing.region,
        neighborhood: listing.neighborhood,
        listingType: listing.listing_type,
        attributes: listing.attributes,
        areaSqm: listing.area_sqm,
        floor: listing.floor,
      });
      const gallery = await fetchPublicListingImages(id);
      setImages(gallery.map((g) => ({ id: g.id, src: g.src })));
      if (isMarketingVideoProductEnabled()) {
        const vids = await fetchPublicListingVideos(id);
        setVideos(vids);
      }
      await recordMarketingListingEvent(id, 'listing_view');
      setLoading(false);
    })();
  }, [id]);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        {loading ? (
          <p className="text-center text-muted-foreground">טוען מודעה…</p>
        ) : !meta ? (
          <EmptyState
            icon={Building2}
            title="המודעה לא זמינה"
            description="ייתכן שהוסרה או שטרם פורסמה."
          />
        ) : (
          <>
            <div>
              <p className="text-meta text-sm">{meta.type}</p>
              <h1 className="text-2xl font-bold">{title}</h1>
              <p className="text-muted-foreground">{meta.city}</p>
              <p className="mt-2 text-xl font-semibold text-primary">{meta.price}</p>
            </div>
            <MarketingListingMediaGallery
              images={images}
              videos={videos}
              onVideoPlay={() => id && void recordMarketingListingEvent(id, 'video_start')}
            />
            {meta ? (
              <MarketingListingPublicFacts
                attributes={meta.attributes}
                areaSqm={meta.areaSqm}
                floor={meta.floor}
                region={meta.region}
                neighborhood={meta.neighborhood}
                listingType={meta.listingType}
              />
            ) : null}
            {description ? <p className="text-sm leading-relaxed text-foreground/90">{description}</p> : null}
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => id && void recordMarketingListingEvent(id, 'contact')}
            >
              יצירת קשר
            </Button>
          </>
        )}
      </div>
    </PublicLayout>
  );
}