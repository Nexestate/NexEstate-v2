import { Building2, CalendarDays, MapPin, Ruler } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import type { PublicMarketingListingRow } from '../../lib/marketingListingsSchema';
import { formatCurrency } from '../../lib/utils';

type Props = {
  listing: PublicMarketingListingRow;
  coverUrl?: string;
};

export function PublicListingCard({ listing, coverUrl }: Props) {
  const isRent = listing.listing_type === 'rent';
  return (
    <Link
      to={`/listings/${listing.id}`}
      className="group block overflow-hidden rounded-2xl border border-border/80 bg-card transition-colors hover:border-primary/50"
      data-testid="public-listing-card"
    >
      <div className="relative aspect-[4/3] bg-gradient-to-br from-primary/10 to-accent/10">
        {coverUrl ? (
          <img src={coverUrl} alt={listing.title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Building2 className="h-12 w-12 text-primary/40" aria-hidden />
          </div>
        )}
        <Badge variant={isRent ? 'success' : 'primary'} className="absolute start-3 top-3">
          {isRent ? 'להשכרה' : 'למכירה'}
        </Badge>
      </div>
      <div className="space-y-2 p-4">
        <h3 className="font-semibold leading-snug group-hover:text-primary">{listing.title}</h3>
        {listing.city || listing.address ? (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {[listing.address, listing.city].filter(Boolean).join(', ')}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {listing.area_sqm != null ? (
            <span className="flex items-center gap-1">
              <Ruler className="h-3 w-3" aria-hidden />
              {listing.area_sqm} מ״ר
            </span>
          ) : null}
          {listing.available_from ? (
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3 w-3" aria-hidden />
              פנוי מ-{new Date(listing.available_from).toLocaleDateString('he-IL')}
            </span>
          ) : null}
        </div>
        <p className="text-lg font-bold text-primary">
          {listing.asking_price != null
            ? `${formatCurrency(listing.asking_price)}${isRent ? ' / חודש' : ''}`
            : 'מחיר לפי פנייה'}
        </p>
      </div>
    </Link>
  );
}
