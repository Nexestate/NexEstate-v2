import { MapPin, Banknote } from 'lucide-react';
import {
  CONDITION_LABELS,
  MARKETING_SUBTYPE_LABELS,
  amenitiesForDisplay,
  AMENITY_LABELS,
  type MarketingListingAttributes,
} from '../../../lib/marketingListingAttributes';
import { PROPERTY_STATUS_LABELS } from '../../../lib/constants';
import type { PropertyStatus } from '../../../types';
import { formatListingPrice } from '../../../lib/utils';

type Props = {
  title: string;
  status: PropertyStatus;
  city: string;
  region?: string;
  neighborhood?: string;
  address?: string;
  showExactAddress?: boolean;
  price: string;
  description?: string;
  attrs: MarketingListingAttributes;
  imageCount: number;
  videoCount: number;
};

export function MarketingListingPreview({
  title,
  status,
  city,
  region,
  neighborhood,
  address,
  showExactAddress,
  price,
  description,
  attrs,
  imageCount,
  videoCount,
}: Props) {
  const amenityKeys = amenitiesForDisplay(attrs);
  const priceNum = Number(price.replace(/,/g, ''));
  const priceLabel = Number.isFinite(priceNum)
    ? formatListingPrice(priceNum, { perMonth: status === 'for_rent' })
    : '—';

  const location = [region, city, neighborhood].filter(Boolean).join(' · ');
  const addrLine =
    showExactAddress && address ? address : neighborhood ? `${neighborhood}, ${city}` : city;

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
        {imageCount > 0 ? `${imageCount} תמונות להצגה` : 'הוסיפו תמונות לתצוגה עשירה'}
        {videoCount > 0 ? ` · ${videoCount} סרטונים` : null}
      </div>
      <div className="space-y-3 p-4">
        <div>
          <p className="text-xs text-primary">
            {PROPERTY_STATUS_LABELS[status]} · {MARKETING_SUBTYPE_LABELS[attrs.subtype]}
          </p>
          <h3 className="text-lg font-bold">{title || 'כותרת המודעה'}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            {location || 'מיקום'}
          </p>
          {addrLine ? <p className="text-xs text-muted-foreground">{addrLine}</p> : null}
        </div>
        <p className="flex items-center gap-2 text-xl font-semibold text-primary">
          <Banknote className="h-5 w-5" />
          {priceLabel}
        </p>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {attrs.builtAreaSqm ? (
            <div>
              <dt className="text-muted-foreground">שטח בנוי</dt>
              <dd className="font-medium">{attrs.builtAreaSqm} מ״ר</dd>
            </div>
          ) : null}
          {attrs.rooms ? (
            <div>
              <dt className="text-muted-foreground">חדרים</dt>
              <dd className="font-medium">{attrs.rooms}</dd>
            </div>
          ) : null}
          {attrs.floor != null ? (
            <div>
              <dt className="text-muted-foreground">קומה</dt>
              <dd className="font-medium">
                {attrs.floor}
                {attrs.totalFloors ? ` / ${attrs.totalFloors}` : ''}
              </dd>
            </div>
          ) : null}
          {attrs.condition ? (
            <div>
              <dt className="text-muted-foreground">מצב</dt>
              <dd className="font-medium">{CONDITION_LABELS[attrs.condition]}</dd>
            </div>
          ) : null}
          {attrs.yearBuilt ? (
            <div>
              <dt className="text-muted-foreground">שנת בנייה</dt>
              <dd className="font-medium">{attrs.yearBuilt}</dd>
            </div>
          ) : null}
        </dl>
        {amenityKeys.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {amenityKeys.map((k) => (
              <span key={k} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                {AMENITY_LABELS[k]}
              </span>
            ))}
          </div>
        ) : null}
        {description ? (
          <p className="line-clamp-4 text-sm leading-relaxed text-foreground/90">{description}</p>
        ) : null}
      </div>
    </article>
  );
}