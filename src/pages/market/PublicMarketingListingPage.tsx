import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { fetchPublicBrokerProfileByUserId } from '../../lib/services/brokerPublicProfileService';
import { searchPublishedMarketingListingsPage, type MarketingSearchHit } from '../../lib/marketingListingSearch';
import { coerceMarketingAttributes } from '../../lib/marketingListingAttributes';
import { formatListingPrice } from '../../lib/utils';
import { isMarketingVideoProductEnabled } from '../../lib/productCapabilities';
import { MarketingListingPublicFacts } from '../../components/market/MarketingListingPublicFacts';

function pricePerSqm(price: number | null, area: number | null, rent: boolean): string | null {
  if (!price || !area || price <= 0 || area <= 0 || !Number.isFinite(price / area)) return null;
  const value = Math.round(price / area);
  return rent ? `₪${value.toLocaleString('he-IL')} למ״ר לחודש` : `₪${value.toLocaleString('he-IL')} למ״ר`;
}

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
    brokerDisplayName: string | null;
    brokerSlug: string | null;
    brokerHeadline: string | null;
  } | null>(null);
  const [images, setImages] = useState<{ id: string; src: string }[]>([]);
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof fetchPublicListingVideos>>>([]);
  const [similar, setSimilar] = useState<MarketingSearchHit[]>([]);
  const [contactOpen, setContactOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setMeta(null);
    setImages([]);
    setVideos([]);
    setSimilar([]);
    setContactOpen(false);
    void (async () => {
      let listing: Awaited<ReturnType<typeof fetchPublicMarketingListing>> = null;
      try {
        listing = await fetchPublicMarketingListing(id);
      } catch {
        listing = null;
      }
      if (cancelled) return;
      if (!listing) {
        setLoading(false);
        return;
      }
      const attrs = coerceMarketingAttributes(listing.attributes);
      const area = attrs?.builtAreaSqm && attrs.builtAreaSqm > 0 ? attrs.builtAreaSqm : listing.area_sqm;
      setTitle(listing.title);
      setDescription(listing.description);
      let brokerSlug: string | null = null;
      let brokerHeadline: string | null = null;
      let brokerDisplayName = listing.broker_display_name?.trim() || null;
      const brokerUserId = listing.broker_user_id ?? null;
      if (brokerUserId) {
        try {
          const profile = await fetchPublicBrokerProfileByUserId(brokerUserId);
          brokerSlug = profile?.slug ?? null;
          brokerDisplayName ||= profile?.display_name?.trim() || profile?.trade_name?.trim() || null;
          brokerHeadline = profile?.headline ?? profile?.trade_name ?? null;
        } catch {
          brokerSlug = null;
        }
      }
      if (cancelled) return;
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
        areaSqm: area,
        floor: listing.floor,
        askingPrice: listing.asking_price,
        publishedAt: listing.published_at,
        brokerDisplayName,
        brokerSlug,
        brokerHeadline,
      });
      setLoading(false);
      void recordMarketingListingEvent(id, 'listing_view').catch(() => undefined);
      const gallery = await fetchPublicListingImages(id).catch(() => []);
      if (cancelled) return;
      setImages(gallery.map((g) => ({ id: g.id, src: g.src })));
      if (isMarketingVideoProductEnabled()) {
        const vids = await fetchPublicListingVideos(id).catch(() => []);
        if (cancelled) return;
        setVideos(vids);
      }
      try {
        const similarPage = await searchPublishedMarketingListingsPage(
          {
            listingType: listing.listing_type,
            city: listing.city ?? undefined,
            subtype: attrs?.subtype,
            excludeId: listing.id,
          },
          0,
          3,
        );
        if (!cancelled) setSimilar(similarPage.hits);
      } catch {
        if (!cancelled) setSimilar([]);
      }
    })();
    return () => { cancelled = true; };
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

  const sqmLabel = meta ? pricePerSqm(meta.askingPrice, meta.areaSqm, meta.listingType === 'rent') : null;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl break-words space-y-6 px-4 py-8">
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
              {sqmLabel ? <p className="text-sm text-muted-foreground">{sqmLabel}</p> : null}
            </div>
            <MarketingListingMediaGallery
              images={images}
              videos={videos}
              onVideoPlay={() => id && void recordMarketingListingEvent(id, 'video_start')}
              onVideoComplete={() => id && void recordMarketingListingEvent(id, 'video_complete')}
            />
            <MarketingListingPublicFacts
              attributes={meta.attributes}
              areaSqm={meta.areaSqm}
              floor={meta.floor}
              region={meta.region}
              neighborhood={meta.neighborhood}
              listingType={meta.listingType}
            />
            {description ? <p className="text-sm leading-relaxed text-foreground/90">{description}</p> : null}
            {meta.brokerDisplayName || meta.brokerSlug ? (
              <Card>
                <CardContent className="space-y-2 pt-6">
                  <h2 className="font-semibold">המפרסם</h2>
                  <p className="text-sm">{meta.brokerDisplayName ?? 'מפרסם המודעה'}</p>
                  {meta.brokerHeadline ? <p className="text-sm text-muted-foreground">{meta.brokerHeadline}</p> : null}
                  {meta.brokerSlug ? (
                    <Link to={`/agent/${meta.brokerSlug}`} className="text-sm text-primary hover:underline">
                      לדף המפרסם
                    </Link>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}
            {meta.listingType === 'sale' && meta.askingPrice ? (
              <Link
                to={`/calculator?price=${meta.askingPrice}`}
                className="inline-flex text-sm text-primary hover:underline"
              >
                פתיחת מחשבון התשואה עם המחיר המבוקש
              </Link>
            ) : null}
            {contactOpen && id ? (
              <Card>
                <CardContent className="space-y-4 pt-6">
                  <h2 className="font-semibold">פנייה על הנכס</h2>
                  <p className="text-meta text-xs">הפרטים יועברו למפרסם בלבד, לצורך חזרה אליכם בנוגע למודעה זו.</p>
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
                יצירת קשר עם המפרסם
              </Button>
            )}
            {similar.length ? (
              <section className="space-y-3">
                <h2 className="font-semibold">מודעות דומות שפורסמו</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {similar.map((hit) => (
                    <Link
                      key={hit.id}
                      to={`/market/listing/${hit.id}`}
                      className="rounded-xl border border-border p-3 text-sm hover:border-primary/50"
                    >
                      <p className="font-medium">{hit.title}</p>
                      <p className="text-muted-foreground">{hit.city}</p>
                      <p className="text-primary">
                        {formatListingPrice(hit.asking_price, { perMonth: hit.listing_type === 'rent' })}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
