import { ExternalLink, Film, MessageCircle, Share2, ThumbsUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ClientListingMatchExplanation } from '../../lib/clientMatchExplain';
import type { ClientListingOfferRow } from '../../lib/services/clientListingOfferService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { formatCurrency } from '../../lib/utils';

const FIT_LABELS: Record<ClientListingMatchExplanation['fitLevel'], string> = {
  strong: 'התאמה טובה',
  partial: 'התאמה חלקית',
  exploratory: 'לבדיקה',
};

const FIT_VARIANT: Record<ClientListingMatchExplanation['fitLevel'], 'success' | 'primary' | 'outline'> =
  {
    strong: 'success',
    partial: 'primary',
    exploratory: 'outline',
  };

type Props = {
  matches: ClientListingMatchExplanation[];
  offers: ClientListingOfferRow[];
  clientName: string;
  onMarkOffered: (listingId: string) => void;
  onDismissOffer: (offerId: string) => void;
  emptyMessage?: string;
};

export function ClientPropertyMatchList({
  matches,
  offers,
  clientName,
  onMarkOffered,
  onDismissOffer,
  emptyMessage = 'לא נמצאו מודעות מתאימות לפי ההעדפות. עדכנו פרופיל ביקוש ולחצו חיפוש מחדש.',
}: Props) {
  const offerByListing = new Map(offers.map((o) => [o.listingId, o]));

  if (!matches.length) {
    return <p className="py-4 text-center text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-3">
      {matches.map((m) => {
        const offer = offerByListing.get(m.listingId);
        const listingUrl = `${window.location.origin}/market/listing/${m.listingId}`;
        const videoUrl = `${listingUrl}#media`;
        return (
          <article
            key={m.listingId}
            className="rounded-xl border border-border bg-card/40 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link
                  to={`/market/listing/${m.listingId}`}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  {m.title}
                </Link>
                <p className="text-meta text-xs text-muted-foreground">
                  {m.city}
                  {m.subtypeLabel ? ` · ${m.subtypeLabel}` : ''}
                  {m.askingPrice != null ? ` · ${formatCurrency(m.askingPrice)}` : ''}
                </p>
              </div>
              <Badge variant={FIT_VARIANT[m.fitLevel]}>{FIT_LABELS[m.fitLevel]}</Badge>
            </div>
            <p className="text-sm text-foreground/90">{m.summary}</p>
            {m.met.length > 0 ? (
              <ul className="text-xs text-muted-foreground">
                {m.met.slice(0, 6).map((line) => (
                  <li key={line}>✓ {line}</li>
                ))}
              </ul>
            ) : null}
            {m.gaps.length > 0 ? (
              <ul className="text-xs text-warning">
                {m.gaps.map((line) => (
                  <li key={line}>△ {line}</li>
                ))}
              </ul>
            ) : null}
            {m.unknown.length > 0 ? (
              <p className="text-meta text-xs text-muted-foreground">
                מידע חסר: {m.unknown.slice(0, 4).join(' · ')}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/market/listing/${m.listingId}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted/50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                מודעה
              </Link>
              <a
                href={videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted/50"
              >
                <Film className="h-3.5 w-3.5" />
                סרטון
              </a>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void navigator.clipboard.writeText(listingUrl)}
              >
                <Share2 className="h-3.5 w-3.5" />
                העתקת קישור
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const text = `שלום ${clientName}, מצאתי מודעה שעשויה להתאים: ${m.title} — ${listingUrl}`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
                }}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </Button>
              {offer?.status === 'offered' ? (
                <Badge variant="outline">הוצע ללקוח</Badge>
              ) : (
                <Button type="button" size="sm" onClick={() => onMarkOffered(m.listingId)}>
                  <ThumbsUp className="h-3.5 w-3.5" />
                  סימון כהוצע
                </Button>
              )}
              {offer?.status === 'offered' ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => onDismissOffer(offer.id)}>
                  הסרה מרשימת ההצעות
                </Button>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}