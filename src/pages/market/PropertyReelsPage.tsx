import { Film, Heart, MessageCircle, Share2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { isPropertyReelsFeedEnabled } from '../../lib/productCapabilities';
import { recordMarketingListingEvent } from '../../lib/marketingAnalytics';
import { bindMarketingVideoComplete } from '../../lib/marketingVideoComplete';
import { fetchPublicReelsFeed, type ReelFeedItem } from '../../lib/services/publicMarketingService';
import { formatListingPrice } from '../../lib/utils';

export function PropertyReelsPage() {
  const enabled = isPropertyReelsFeedEnabled();
  const [items, setItems] = useState<ReelFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [active, setActive] = useState(0);
  const videoRefs = useRef<Map<number, HTMLVideoElement>>(new Map());

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void fetchPublicReelsFeed(30)
      .then((rows) => {
        setItems(rows);
        setLoadError(false);
      })
      .catch(() => {
        setItems([]);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [enabled]);

  useEffect(() => {
    if (!enabled || items.length === 0) return;
    void recordMarketingListingEvent(items[active]!.id, 'listing_view');
    videoRefs.current.forEach((el, idx) => {
      if (idx === active) {
        void el.play().catch(() => undefined);
        void recordMarketingListingEvent(items[idx]!.id, 'video_start', { video_id: items[idx]!.video.id });
      } else {
        el.pause();
        el.currentTime = 0;
      }
    });
  }, [active, enabled, items]);

  useEffect(() => {
    if (!enabled || items.length === 0) return;
    const el = videoRefs.current.get(active);
    const row = items[active];
    if (!el || !row) return;
    return bindMarketingVideoComplete(el, () => {
      void recordMarketingListingEvent(row.id, 'video_complete', { video_id: row.video.id });
    });
  }, [active, enabled, items]);

  const onIntersect = useCallback(
    (index: number) => {
      setActive(index);
    },
    [],
  );

  if (!enabled) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-lg px-4 py-16">
          <EmptyState
            icon={Film}
            title="פיד Reels אינו פעיל"
            description="תכונה זו תופעל לאחר פריסה מבוקרת בסביבה."
          />
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col">
        <header className="border-b border-border/80 px-4 py-3 text-center">
          <h1 className="text-lg font-bold">סרטוני נכסים</h1>
          <p className="text-meta text-xs">מודעות מפורסמות בלבד</p>
        </header>
        {loading ? (
          <p className="p-8 text-center text-muted-foreground">טוען…</p>
        ) : loadError ? (
          <EmptyState
            icon={Film}
            className="py-16"
            title="לא ניתן לטעון את הפיד"
            description="בדקו את החיבור ונסו שוב מאוחר יותר."
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Film}
            className="py-16"
            title="אין סרטונים בפיד עדיין"
            description="כשמתווכים יפרסמו סרטונים אנכיים למודעות, הם יופיעו כאן."
          />
        ) : (
          <div className="relative flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain">
            {items.map((item, index) => (
              <ReelSlide
                key={item.id}
                item={item}
                index={index}
                isActive={index === active}
                onVisible={() => onIntersect(index)}
                registerVideo={(el) => {
                  if (el) videoRefs.current.set(index, el);
                  else videoRefs.current.delete(index);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}

function ReelSlide({
  item,
  index,
  isActive,
  onVisible,
  registerVideo,
}: {
  item: ReelFeedItem;
  index: number;
  isActive: boolean;
  onVisible: () => void;
  registerVideo: (el: HTMLVideoElement | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onVisible();
      },
      { threshold: 0.6 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [onVisible]);

  const priceLabel = formatListingPrice(item.asking_price, {
    perMonth: item.listing_type === 'rent',
  });

  return (
    <section
      ref={ref}
      className="relative flex min-h-[calc(100dvh-8rem)] snap-start flex-col justify-end bg-black"
      aria-label={item.title}
    >
      <video
        ref={registerVideo}
        src={item.video.src}
        poster={item.video.posterSrc ?? undefined}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        loop
        muted
        preload={index <= 1 ? 'metadata' : 'none'}
      />
      <div className="relative z-10 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-4 pb-8 text-white">
        <p className="text-meta text-xs text-white/70">
          {item.listing_type === 'rent' ? 'השכרה' : 'מכירה'}
          {item.broker_name ? ` · ${item.broker_name}` : ''}
        </p>
        <h2 className="text-lg font-bold">{item.title}</h2>
        <p className="text-sm text-white/85">
          {item.city}
          {item.address ? ` · ${item.address}` : ''}
          {item.area_sqm != null ? ` · ${item.area_sqm} מ״ר` : ''}
          {item.floor != null ? ` · קומה ${item.floor}` : ''}
        </p>
        <p className="mt-1 text-base font-semibold text-primary-foreground">{priceLabel}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to={`/market/listing/${item.id}`}
            className="inline-flex min-h-10 items-center rounded-xl bg-muted px-3 text-sm font-medium text-foreground"
            onClick={() => void recordMarketingListingEvent(item.id, 'listing_click')}
          >
            פרטי הנכס
          </Link>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="border-white/30 bg-black/30 text-white"
            aria-label="שיתוף"
            onClick={() => {
              void recordMarketingListingEvent(item.id, 'share');
              if (navigator.share) {
                void navigator.share({ title: item.title, url: `${window.location.origin}/market/listing/${item.id}` });
              }
            }}
          >
            <Share2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="border-white/30 bg-black/30 text-white"
            aria-label="מועדפים"
            onClick={() => void recordMarketingListingEvent(item.id, 'favorite')}
          >
            <Heart className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="border-white/30 bg-black/30 text-white"
            aria-label="יצירת קשר"
            onClick={() => void recordMarketingListingEvent(item.id, 'contact')}
          >
            <MessageCircle className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {!isActive ? <div className="absolute inset-0 z-[5] bg-black/20" aria-hidden /> : null}
    </section>
  );
}