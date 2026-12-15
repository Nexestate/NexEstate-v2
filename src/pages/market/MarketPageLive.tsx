import { Film, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { MarketingAdvancedFilters } from '../../components/market/MarketingAdvancedFilters';
import { Button } from '../../components/ui/Button';
import { parseHebrewListingQuery } from '../../lib/hebrewListingQueryParser';
import {
  searchPublishedMarketingListings,
  type MarketingSearchFilters,
  type MarketingSearchHit,
} from '../../lib/marketingListingSearch';
import { formatListingPrice } from '../../lib/utils';

export function MarketPageLive() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [nlQuery, setNlQuery] = useState('');
  const [parsedLabels, setParsedLabels] = useState<string[]>([]);
  const [filters, setFilters] = useState<MarketingSearchFilters>(() => {
    const listingType = searchParams.get('type');
    const initial: MarketingSearchFilters = {};
    if (listingType === 'rent' || listingType === 'sale') initial.listingType = listingType;
    if (searchParams.get('category') === 'מסחרי') {
      initial.storeDisplayWindow = true;
    }
    return initial;
  });
  const [hits, setHits] = useState<MarketingSearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = async (f: MarketingSearchFilters) => {
    setLoading(true);
    try {
      const rows = await searchPublishedMarketingListings(f);
      setHits(rows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runSearch(filters);
  }, []);

  const onNlSubmit = () => {
    const parsed = parseHebrewListingQuery(nlQuery);
    const labels: string[] = [];
    if (parsed.city) labels.push(`עיר: ${parsed.city}`);
    if (parsed.listingType) labels.push(parsed.listingType === 'rent' ? 'השכרה' : 'מכירה');
    if (parsed.minRooms) labels.push(`${parsed.minRooms} חדרים`);
    if (parsed.maxPrice) labels.push(`עד ₪${parsed.maxPrice.toLocaleString('he-IL')}`);
    if (parsed.region) labels.push(`אזור: ${parsed.region}`);
    if (parsed.subtype) labels.push(`סוג: ${parsed.subtype}`);
    if (parsed.industrialTruckAccess) labels.push('גישה למשאית');
    if (parsed.storeDisplayWindow) labels.push('חזית מסחרית');
    for (const a of parsed.amenityHints) labels.push(a.label);
    setParsedLabels(labels);
    const next: MarketingSearchFilters = {
      ...filters,
      query: parsed.query,
      city: parsed.city ?? filters.city,
      region: parsed.region ?? filters.region,
      listingType: parsed.listingType ?? filters.listingType,
      subtype: parsed.subtype ?? filters.subtype,
      minRooms: parsed.minRooms ?? filters.minRooms,
      maxPrice: parsed.maxPrice ?? filters.maxPrice,
      requiredAmenities: parsed.requiredAmenities?.length
        ? parsed.requiredAmenities
        : parsed.amenityHints.filter((a) => a.required).map((a) => a.key),
      industrialTruckAccess: parsed.industrialTruckAccess ?? filters.industrialTruckAccess,
      storeDisplayWindow: parsed.storeDisplayWindow ?? filters.storeDisplayWindow,
    };
    setFilters(next);
    void runSearch(next);
  };

  const summary = useMemo(() => `${hits.length} מודעות`, [hits.length]);

  return (
    <PublicLayout>
      <PageHero title="חיפוש נכסים" subtitle="חיפוש מתקדם על בסיס מאפיינים מובנים — ללא המצאת נתונים">
        <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-card/80 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="h-11 flex-1 rounded-xl border border-border bg-muted/40 px-4 text-sm"
              placeholder='לדוגמה: דירת 4 חדרים בכרמיאל עד מיליון וחצי עם חניה ומעלית'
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
        </div>
      </PageHero>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10">
        <div className="flex justify-end">
          <Link to="/reels" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
            <Film className="h-4 w-4" />
            Reels
          </Link>
        </div>
        <MarketingAdvancedFilters
          filters={filters}
          onChange={(next) => {
            setFilters(next);
            const sp = new URLSearchParams(searchParams);
            if (next.listingType) sp.set('type', next.listingType);
            else sp.delete('type');
            setSearchParams(sp, { replace: true });
            void runSearch(next);
          }}
        />
        <p className="text-sm text-muted-foreground">{loading ? 'טוען…' : summary}</p>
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
      </div>
    </PublicLayout>
  );
}