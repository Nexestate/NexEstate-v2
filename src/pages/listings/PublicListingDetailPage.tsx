import { ArrowRight, Building2, CalendarDays, Layers, MapPin, Ruler } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { ListingLeadForm } from '../../components/listings/ListingLeadForm';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import type { MarketingListingImageRow, PublicMarketingListingRow } from '../../lib/marketingListingsSchema';
import { fetchPublicMarketingListing, signMarketingImagePaths } from '../../lib/services';
import { cn, formatCurrency } from '../../lib/utils';

const VAT_LABELS = { including: 'כולל מע״מ', excluding: 'לא כולל מע״מ', exempt: 'פטור ממע״מ' } as const;

export function PublicListingDetailPage() {
  const { listingId = '' } = useParams();
  const [listing, setListing] = useState<PublicMarketingListingRow | null>(null);
  const [images, setImages] = useState<MarketingListingImageRow[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicMarketingListing(listingId)
      .then(async (res) => {
        if (cancelled) return;
        setListing(res?.listing ?? null);
        setImages(res?.images ?? []);
        if (res) {
          const paths = [res.listing.cover_image_path ?? '', ...res.images.map((i) => i.storage_path)];
          const signed = await signMarketingImagePaths(paths);
          if (!cancelled) {
            setUrls(signed);
            setActive(res.listing.cover_image_path ?? res.images[0]?.storage_path ?? null);
          }
        }
      })
      .catch(() => !cancelled && setListing(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  if (loading) {
    return (
      <PublicLayout>
        <p className="py-20 text-center text-muted-foreground">טוען מודעה...</p>
      </PublicLayout>
    );
  }

  if (!listing) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-xl px-4 py-16" dir="rtl">
          <EmptyState icon={Building2} title="המודעה אינה זמינה" description="ייתכן שהמודעה הוסרה, הושהתה או שהיחידה כבר אינה פנויה." />
          <p className="mt-4 text-center">
            <Link to="/listings" className="text-primary hover:underline">
              לכל המודעות
            </Link>
          </p>
        </div>
      </PublicLayout>
    );
  }

  const isRent = listing.listing_type === 'rent';
  const gallery = images.length > 0 ? images.map((i) => i.storage_path) : listing.cover_image_path ? [listing.cover_image_path] : [];

  return (
    <PublicLayout>
      <article className="mx-auto max-w-6xl px-4 py-8" dir="rtl" data-testid="public-listing-detail">
        <Link to="/listings" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowRight className="h-4 w-4" aria-hidden />
          חזרה למודעות
        </Link>
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-border bg-muted">
              {active && urls[active] ? (
                <img src={urls[active]} alt={listing.title} className="aspect-[16/10] w-full object-cover" />
              ) : (
                <div className="flex aspect-[16/10] items-center justify-center">
                  <Building2 className="h-16 w-16 text-primary/30" aria-hidden />
                </div>
              )}
            </div>
            {gallery.length > 1 ? (
              <ul className="flex gap-2 overflow-x-auto" aria-label="תמונות">
                {gallery.map((path) => (
                  <li key={path}>
                    <button
                      type="button"
                      onClick={() => setActive(path)}
                      className={cn('overflow-hidden rounded-lg border-2', active === path ? 'border-primary' : 'border-transparent')}
                    >
                      {urls[path] ? <img src={urls[path]} alt="" className="h-16 w-24 object-cover" /> : <span className="block h-16 w-24 bg-muted" />}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <header className="space-y-2">
              <Badge variant={isRent ? 'success' : 'primary'}>{isRent ? 'להשכרה' : 'למכירה'}</Badge>
              <h1 className="text-2xl font-extrabold sm:text-3xl">{listing.title}</h1>
              {listing.city || listing.address ? (
                <p className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="h-4 w-4" aria-hidden />
                  {[listing.address, listing.city].filter(Boolean).join(', ')}
                </p>
              ) : null}
              <p className="text-2xl font-bold text-primary">
                {listing.asking_price != null
                  ? `${formatCurrency(listing.asking_price)}${isRent ? ' / חודש' : ''}`
                  : 'מחיר לפי פנייה'}
                {listing.vat_mode ? (
                  <span className="ms-2 text-sm font-normal text-muted-foreground">{VAT_LABELS[listing.vat_mode]}</span>
                ) : null}
              </p>
            </header>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {listing.area_sqm != null ? <Fact icon={Ruler} label="שטח" value={`${listing.area_sqm} מ״ר`} /> : null}
              {listing.floor != null ? <Fact icon={Layers} label="קומה" value={String(listing.floor)} /> : null}
              {listing.available_from ? (
                <Fact icon={CalendarDays} label="פנוי מ-" value={new Date(listing.available_from).toLocaleDateString('he-IL')} />
              ) : null}
            </dl>
            {listing.description ? (
              <section>
                <h2 className="mb-2 text-lg font-semibold">תיאור</h2>
                <p className="whitespace-pre-line text-muted-foreground">{listing.description}</p>
              </section>
            ) : null}
          </div>
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <ListingLeadForm listingId={listing.id} />
          </aside>
        </div>
      </article>
    </PublicLayout>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Ruler; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}
