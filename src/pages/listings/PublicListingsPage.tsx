import { Megaphone, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PublicListingCard } from '../../components/listings/PublicListingCard';
import { PageHero } from '../../components/market/PageHero';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import type { MarketingListingType, PublicMarketingListingRow } from '../../lib/marketingListingsSchema';
import { fetchPublicMarketingListings, signMarketingImagePaths } from '../../lib/services';

function numParam(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function PublicListingsPage() {
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState({
    q: params.get('q') ?? '',
    city: params.get('city') ?? '',
    type: params.get('type') ?? '',
    minPrice: params.get('minPrice') ?? '',
    maxPrice: params.get('maxPrice') ?? '',
  });
  const [rows, setRows] = useState<PublicMarketingListingRow[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filters = useMemo(
    () => ({
      q: params.get('q') ?? undefined,
      city: params.get('city') ?? undefined,
      listingType: (['rent', 'sale'].includes(params.get('type') ?? '') ? params.get('type') : undefined) as
        | MarketingListingType
        | undefined,
      minPrice: numParam(params.get('minPrice')),
      maxPrice: numParam(params.get('maxPrice')),
    }),
    [params],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchPublicMarketingListings(filters)
      .then(async (data) => {
        if (cancelled) return;
        setRows(data);
        const signed = await signMarketingImagePaths(data.map((r) => r.cover_image_path ?? ''));
        if (!cancelled) setCovers(signed);
      })
      .catch(() => !cancelled && setError('לא ניתן לטעון מודעות כעת.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) if (v.trim()) next.set(k, v.trim());
    setParams(next);
  };

  return (
    <PublicLayout>
      <PageHero title="מודעות נכסים" subtitle="יחידות פנויות להשכרה ולמכירה שפורסמו על ידי משווקים במערכת">
        <form
          onSubmit={apply}
          className="grid gap-2 rounded-2xl border border-border bg-card/80 p-3 backdrop-blur sm:grid-cols-6"
          aria-label="חיפוש מודעות"
        >
          <Input
            className="sm:col-span-2"
            name="q"
            placeholder="חיפוש חופשי"
            value={form.q}
            onChange={(e) => setForm((f) => ({ ...f, q: e.target.value }))}
          />
          <Input name="city" placeholder="עיר" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          <select
            name="type"
            aria-label="סוג עסקה"
            className="h-10 rounded-xl border border-border bg-muted/40 px-3 text-sm"
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
          >
            <option value="">הכל</option>
            <option value="rent">להשכרה</option>
            <option value="sale">למכירה</option>
          </select>
          <div className="flex gap-2">
            <Input
              name="minPrice"
              inputMode="numeric"
              placeholder="ממחיר"
              value={form.minPrice}
              onChange={(e) => setForm((f) => ({ ...f, minPrice: e.target.value }))}
            />
            <Input
              name="maxPrice"
              inputMode="numeric"
              placeholder="עד מחיר"
              value={form.maxPrice}
              onChange={(e) => setForm((f) => ({ ...f, maxPrice: e.target.value }))}
            />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" />
            חיפוש
          </Button>
        </form>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 py-8" dir="rtl">
        {loading ? (
          <p className="py-12 text-center text-muted-foreground">טוען מודעות...</p>
        ) : error ? (
          <p className="py-12 text-center text-destructive">{error}</p>
        ) : rows.length === 0 ? (
          <EmptyState icon={Megaphone} title="לא נמצאו מודעות" description="נסו לשנות את סינון החיפוש." />
        ) : (
          <>
            <p className="mb-4 text-sm text-muted-foreground">{rows.length} מודעות</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((l) => (
                <PublicListingCard key={l.id} listing={l} coverUrl={l.cover_image_path ? covers[l.cover_image_path] : undefined} />
              ))}
            </div>
          </>
        )}
      </section>
    </PublicLayout>
  );
}
