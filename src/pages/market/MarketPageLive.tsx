import { Film, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { MarketingAdvancedFilters } from '../../components/market/MarketingAdvancedFilters';
import { Button } from '../../components/ui/Button';
import {
  searchPublishedMarketingListingsPage,
  type MarketingSearchFilters,
  type MarketingSearchHit,
} from '../../lib/marketingListingSearch';
import { readMarketSearchState, writeMarketSearchParams } from '../../lib/marketSearchUrl';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { isPropertyReelsFeedEnabled } from '../../lib/productCapabilities';
import { formatListingPrice } from '../../lib/utils';

const PAGE_SIZE = 24;

export function MarketPageLive() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = readMarketSearchState(searchParams);
  const [nlQuery, setNlQuery] = useState(initial.q);
  const [parsedLabels, setParsedLabels] = useState<string[]>(initial.parsedLabels);
  const [unrecognized, setUnrecognized] = useState(initial.unrecognized);
  const [filters, setFilters] = useState<MarketingSearchFilters>(initial.filters);
  const [hits, setHits] = useState<MarketingSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const request = useRef(0);
  const [failed, setFailed] = useState(false);
  const runSearch = async (nextFilters: MarketingSearchFilters, append = false) => {
    const current = ++request.current;
    setFailed(false);
    if (!append) {
      setHits([]);
      setHasMore(false);
    }
    setLoading(true);
    try {
      const offset = append ? hits.length : 0;
      const page = await searchPublishedMarketingListingsPage(nextFilters, offset, PAGE_SIZE);
      if (current !== request.current) return;
      setHits((prev) => (append ? [...prev, ...page.hits] : page.hits));
      setHasMore(page.hasMore);
    } catch {
      if (current === request.current) setFailed(true);
    } finally {
      if (current === request.current) setLoading(false);
    }
  };

  useEffect(() => {
    const next = readMarketSearchState(searchParams);
    setNlQuery(next.q);
    setParsedLabels(next.parsedLabels);
    setUnrecognized(next.unrecognized);
    setFilters(next.filters);
    void runSearch(next.filters, false);
    // URL is the source of truth for first load, refresh, and back/forward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const syncUrl = (q: string, nextFilters: MarketingSearchFilters) => {
    setSearchParams(writeMarketSearchParams({ q, filters: nextFilters }), { replace: false });
  };

  const onNlSubmit = () => {
    setSearchParams(nlQuery.trim() ? { q: nlQuery.trim() } : {});
  };

  const summary = useMemo(() => `${hits.length} מודעות`, [hits.length]);

  return (
    <PublicLayout>
      <PageHero title="חיפוש נכסים" subtitle="חיפוש לפי סוג נכס, עיר, מחיר ומאפיינים — רק מתוך מודעות שפורסמו">
        <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-card/80 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="חיפוש נכסים"
              className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-muted/40 px-4 text-sm"
              placeholder='לדוגמה: משרד להשכרה בחיפה, מחסן עם גישה למשאית, או דירת 4 חדרים בכרמיאל'
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onNlSubmit()}
            />
            <Button type="button" onClick={onNlSubmit}>
              <Sparkles className="h-4 w-4" />
              חיפוש חכם
            </Button>
          </div>
          {parsedLabels.length ? (
            <p className="text-xs text-muted-foreground">
              זוהו מסננים: {parsedLabels.join(' · ')} — ניתן לעדכן למטה
            </p>
          ) : null}
          {unrecognized ? (
            <p className="text-xs text-muted-foreground">
              לא זוהו מסננים מובנים. מוצגות התאמות טקסט מתוך המודעות שפורסמו, אם קיימות.
            </p>
          ) : null}
        </div>
      </PageHero>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10">
        {isPropertyReelsFeedEnabled() && !isDemoMode() && <div className="flex justify-end">
          <Link to="/reels" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
            <Film className="h-4 w-4" />
            סרטוני נכסים
          </Link>
        </div>}
        <MarketingAdvancedFilters
          filters={filters}
          onChange={(next) => {
            setFilters(next);
            syncUrl(initial.q, next);
          }}
        />
        {!isDemoMode() && <p className="text-sm text-muted-foreground">{loading ? 'טוען…' : summary}</p>}
        {failed && <p role="alert">טעינת המודעות נכשלה. נסו שוב.</p>}
        {isDemoMode() && <p role="status">החיבור למודעות שפורסמו אינו זמין כרגע.</p>}
        {!isDemoMode() && !failed && !loading && hits.length === 0 ? (
          <p className="rounded-xl border border-border bg-card/40 px-4 py-6 text-sm text-muted-foreground">
            לא נמצאו מודעות שפורסמו התואמות לחיפוש. אפשר לשנות מסננים או לנקות את השאילתה.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hits.map((h) => (
            <Link
              key={h.id}
              to={`/market/listing/${h.id}`}
              className="rounded-2xl border border-border p-4 transition hover:border-primary/50"
            >
              <p className="text-xs text-primary">{h.listing_type === 'rent' ? 'השכרה' : 'מכירה'}</p>
              <h3 className="font-semibold">{h.title}</h3>
              <p className="text-sm text-muted-foreground">
                {h.city}
                {h.neighborhood ? ` · ${h.neighborhood}` : ''}
              </p>
              <p className="mt-2 font-medium text-primary">
                {formatListingPrice(h.asking_price, { perMonth: h.listing_type === 'rent' })}
              </p>
            </Link>
          ))}
        </div>
        {hasMore ? (
          <div className="flex justify-center">
            <Button type="button" variant="outline" disabled={loading} onClick={() => void runSearch(filters, true)}>
              טען עוד מודעות
            </Button>
          </div>
        ) : null}
      </div>
    </PublicLayout>
  );
}
