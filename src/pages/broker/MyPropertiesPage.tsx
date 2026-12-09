import { Building2, Eye, MapPin, Megaphone, Plus, Share2, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { SharePropertyModal } from '../../components/property/SharePropertyModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { PROPERTY_KIND_LABELS, PROPERTY_STATUS_LABELS } from '../../lib/constants';
import { filterMarketingListings, filterWithoutMarketingIntent } from '../../lib/marketingListings';
import { MarketingListingsTable } from '../../components/broker/MarketingListingsTable';
import { UnitListingDraftModal } from '../../components/broker/UnitListingDraftModal';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchAllMarketingListings,
  fetchLeads,
  fetchMarketingListingsForProperty,
  fetchProperties,
  publishMarketingListing,
  PUBLISH_BLOCK_MESSAGES,
  setMarketingListingLifecycle,
} from '../../lib/services';
import type { MarketingListingRow } from '../../lib/marketingListingsSchema';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { formatListingPrice } from '../../lib/utils';
import type { PropertyKind } from '../../types';
import type { PropertyWithUnits } from '../../types/domain';

const STATUS_VARIANTS: Record<string, 'primary' | 'success' | 'outline'> = {
  for_sale: 'primary',
  for_rent: 'success',
};

export function MyPropertiesPage() {
  useSetPageHeader('נכסים לשיווק', 'מודעות פעילות למכירה או להשכרה — נפרד מניהול תפעולי');
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const [properties, setProperties] = useState<PropertyWithUnits[]>([]);
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [shareTarget, setShareTarget] = useState<{ id: string; title: string } | null>(null);
  const [marketingRows, setMarketingRows] = useState<MarketingListingRow[]>([]);
  const [editingListing, setEditingListing] = useState<MarketingListingRow | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const [owned, leads, adRows] = await Promise.all([
        fetchProperties(user.id),
        fetchLeads(user.id),
        fetchAllMarketingListings(),
      ]);
      setProperties(owned);
      setMarketingRows(adRows);
      const counts: Record<string, number> = {};
      for (const lead of leads) {
        const pid = lead.property_id;
        if (pid) counts[pid] = (counts[pid] ?? 0) + 1;
      }
      setLeadCounts(counts);
    } catch (err) {
      const msg =
        err instanceof ServiceError
          ? err.message
          : 'לא הצלחנו לטעון את המודעות. נסו שוב מאוחר יותר.';
      setError(msg);
      setProperties([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated(['property', 'unit'], load);

  const listings = useMemo(() => filterMarketingListings(properties), [properties]);
  const notListed = useMemo(() => filterWithoutMarketingIntent(properties), [properties]);
  const propertyTitleById = useMemo(
    () => Object.fromEntries(properties.map((p) => [p.id, p.title])),
    [properties],
  );

  const unitLabelById = useMemo(() => {
    const out: Record<string, string> = {};
    for (const p of properties) for (const u of p.units ?? []) out[u.id] = `יח׳ ${u.unit_number}`;
    return out;
  }, [properties]);

  const editTarget = useMemo(() => {
    if (!editingListing?.unit_id) return null;
    const property = properties.find((p) => p.id === editingListing.property_id);
    const unit = property?.units?.find((u) => u.id === editingListing.unit_id);
    return property && unit ? { property, unit } : null;
  }, [editingListing, properties]);

  const runListingAction = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (err) {
      toast({
        title: 'שגיאה',
        description: err instanceof ServiceError ? err.message : 'הפעולה נכשלה.',
        variant: 'error',
      });
    }
    await load();
  };

  const handlePublishListing = (listingId: string) =>
    runListingAction(async () => {
      const row = marketingRows.find((r) => r.id === listingId);
      if (!row?.unit_id) return;
      const property = properties.find((p) => p.id === row.property_id);
      const unit = property?.units?.find((u) => u.id === row.unit_id);
      if (!unit) return;
      const scoped = await fetchMarketingListingsForProperty(row.property_id);
      const result = await publishMarketingListing(listingId, unit, scoped);
      if ('blocked' in result) {
        toast({ title: 'לא פורסם', description: PUBLISH_BLOCK_MESSAGES[result.blocked], variant: 'warning' });
      } else {
        toast({ title: 'המודעה פורסמה', description: 'הנכס המנוהל לא שונה.', variant: 'success' });
      }
    });

  const handlePauseListing = (id: string) =>
    runListingAction(async () => {
      await setMarketingListingLifecycle(id, 'paused');
    });

  const handleRemoveListing = (id: string) =>
    runListingAction(async () => {
      await setMarketingListingLifecycle(id, 'removed');
    });

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return listings;
    return listings.filter(
      (p) => p.title.includes(q) || p.city.includes(q) || p.address.includes(q),
    );
  }, [listings, search]);

  const grid =
    filtered.length > 0 ? (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((property) => {
          const statusKey = property.status in PROPERTY_STATUS_LABELS ? property.status : 'for_rent';
          const leads = leadCounts[property.id] ?? 0;
          const kindLabel =
            PROPERTY_KIND_LABELS[property.kind as PropertyKind] ?? property.kind ?? 'נכס';
          const perMonth = statusKey === 'for_rent';

          return (
            <Card
              key={property.id}
              className="overflow-hidden border-border/80 transition-colors hover:border-primary/50"
            >
              <div className="flex h-36 items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10 dark:from-primary/20 dark:to-accent/15">
                <Building2 className="h-12 w-12 text-primary/40" aria-hidden />
              </div>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold leading-snug">{property.title}</h3>
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {property.city}
                    </p>
                  </div>
                  <Badge variant={STATUS_VARIANTS[statusKey] ?? 'outline'}>
                    {PROPERTY_STATUS_LABELS[statusKey as keyof typeof PROPERTY_STATUS_LABELS] ??
                      statusKey}
                  </Badge>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-primary">
                    {formatListingPrice(property.price, { perMonth })}
                  </span>
                  <Badge variant="outline">{kindLabel}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    {property.area_sqm
                      ? `${property.area_sqm} מ"ר`
                      : `${property.totalUnits} יחידות`}
                  </span>
                  <span className="flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" aria-hidden />
                    {leads} {leads === 1 ? 'ליד' : 'לידים'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link to={`/broker/properties/${property.id}`} className="min-w-[7rem] flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      <Eye className="h-4 w-4" />
                      ניהול תפעולי
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setShareTarget({ id: property.id, title: property.title })}
                  >
                    <Share2 className="h-4 w-4" />
                    שיתוף
                  </Button>
                  <Link to="/broker/leads" className="min-w-[5rem] flex-1">
                    <Button size="sm" className="w-full">
                      לידים
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    ) : null;

  return (
  <>
    <BrokerWorkspaceShell
      scope="global"
      loading={loading}
      error={error || null}
      onRetry={load}
      scopeDescription="מודעה מוצגת כאן רק לאחר פרסום מפורש מנכס מנוהל (סטטוס למכירה/להשכרה + סימון מודעה פעילה)."
      actions={
        <Button onClick={() => openQuickAdd('property')}>
          <Plus className="h-4 w-4" />
          מודעה חדשה
        </Button>
      }
      kpis={
        listings.length > 0 || notListed.length > 0 ? (
          <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            <Badge variant="primary">{listings.length} מודעות פעילות</Badge>
            {notListed.length > 0 ? (
              <Badge variant="outline">
                {notListed.length} נכסים מנוהלים ללא מודעה פעילה
              </Badge>
            ) : null}
          </div>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="חיפוש מודעה..."
      empty={
        !error && listings.length === 0
          ? {
              icon: Megaphone,
              title: 'אין מודעות לשיווק',
              description:
                notListed.length > 0
                  ? `יש לכם ${notListed.length} נכסים מנוהלים ללא סטטוס שיווק. עדכנו סטטוס למכירה/להשכרה בעריכת הנכס או צרו מודעה חדשה.`
                  : 'צרו נכס ומודעה, או פרסמו יחידה פנויה מנכס מנוהל (תכונה מורחבת — ראה טיוטת סכימה).',
              actionLabel: 'מודעה חדשה',
              onAction: () => openQuickAdd('property'),
            }
          : null
      }
    >
      <MarketingListingsTable
        listings={marketingRows}
        propertyTitles={propertyTitleById}
        unitLabels={unitLabelById}
        onEdit={setEditingListing}
        onPublish={handlePublishListing}
        onPause={handlePauseListing}
        onRemove={handleRemoveListing}
      />
      {grid}
      {notListed.length > 0 && listings.length > 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          <p className="mb-2">נכסים מנוהלים ללא מודעה פעילה ({notListed.length})</p>
          <Link to="/broker/properties" className="font-medium text-primary hover:underline">
            עבור לנכסים מנוהלים
          </Link>
        </div>
      ) : null}
    </BrokerWorkspaceShell>

    {editTarget ? (
      <UnitListingDraftModal
        open
        onClose={() => setEditingListing(null)}
        property={editTarget.property}
        unit={editTarget.unit}
        onChanged={load}
      />
    ) : null}

    {shareTarget && (
      <SharePropertyModal
        open
        onClose={() => setShareTarget(null)}
        propertyId={shareTarget.id}
        propertyTitle={shareTarget.title}
      />
    )}
  </>
  );
}