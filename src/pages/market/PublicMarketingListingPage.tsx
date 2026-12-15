import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { MarketingListingMediaGallery } from '../../components/market/MarketingListingMediaGallery';
import { PublicLeadForm } from '../../components/market/PublicLeadForm';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { recordMarketingListingEvent } from '../../lib/marketingAnalytics';
import { publicCanonicalUrl, setPublicPageMeta } from '../../lib/publicPageMeta';
import { listingJsonLd } from '../../lib/publicStructuredData';
import {
  fetchPublicListingImages,
  fetchPublicListingVideos,
  fetchPublicMarketingListing,
  submitMarketingListingLead,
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
    askingPrice: number | null;
    publishedAt: string | null;
  } | null>(null);
  const [images, setImages] = useState<{ id: string; src: string }[]>([]);
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof fetchPublicListingVideos>>>([]);
  const [contactOpen, setContactOpen] = useState(false);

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
        askingPrice: listing.asking_price,
        publishedAt: listing.published_at,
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

  useEffect(() => {
    if (!id || !meta) return;
    const path = `/market/listing/${id}`;
    const where = [meta.neighborhood, meta.city].filter(Boolean).join(', ');
    const fallbackDescription = `${title} — ${meta.type}${where ? ` ב${where}` : ''}. ${meta.price}`;
    const shareImage = images.find((img) => !img.src.includes('token='))?.src ?? null;
    return setPublicPageMeta({
      title: `${title}${meta.city ? ` | ${meta.city}` : ''} | NexEstate`,
      description: description?.slice(0, 160) || fallbackDescription,
      canonicalPath: path,
      imageUrl: shareImage,
      jsonLd: listingJsonLd({
        url: publicCanonicalUrl(path),
        title,
        description,
        listingType: meta.listingType,
        price: meta.askingPrice,
        city: meta.city,
        region: meta.region,
        neighborhood: meta.neighborhood,
        areaSqm: meta.areaSqm,
        imageUrl: shareImage,
        publishedAt: meta.publishedAt,
      }),
    });
  }, [id, meta, title, description, images]);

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
              onVideoComplete={() => id && void recordMarketingListingEvent(id, 'video_complete')}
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
            {contactOpen && id ? (
              <Card>
                <CardContent className="space-y-4 pt-6">
                  <h2 className="font-semibold">פנייה על הנכס</h2>
                  <p className="text-meta text-xs">הפרטים יועברו למתווך המפרסם בלבד, לצורך חזרה אליכם בנוגע למודעה זו.</p>
                  <PublicLeadForm
                    requirePhone
                    onSubmit={async (v) => {
                      await submitMarketingListingLead({
                        listingId: id,
                        name: v.name,
                        phone: v.phone,
                        email: v.email,
                        message: v.message,
                      });
                      void recordMarketingListingEvent(id, 'lead_submit');
                    }}
                  />
                </CardContent>
              </Card>
            ) : (
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => {
                  setContactOpen(true);
                  if (id) void recordMarketingListingEvent(id, 'contact');
                }}
              >
                יצירת קשר
              </Button>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}