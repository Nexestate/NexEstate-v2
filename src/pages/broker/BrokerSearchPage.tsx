import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { fetchClients, fetchLeases, fetchProperties, fetchTenants } from '../../lib/services';
import { fetchVendorsForSession } from '../../lib/services/serviceRequestsService';

type Hit = { id: string; label: string; detail: string; to: string; kind: string };

export function BrokerSearchPage() {
  useSetPageHeader('חיפוש מרכזי', 'נכסים, שוכרים, חוזים ולקוחות לפי ההרשאות של החשבון');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [draft, setDraft] = useState(query);
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setDraft(query);
  }, [query]);

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    Promise.all([
      fetchProperties(user.id),
      fetchTenants(user.id),
      fetchLeases(user.id),
      fetchClients(user.id),
      fetchVendorsForSession(user.id).catch(() => ({ vendors: [], source: 'dev' as const })),
    ])
      .then(([properties, tenants, leases, clients, vendorPack]) => {
        const next: Hit[] = [];
        for (const property of properties) {
          next.push({
            id: `p-${property.id}`,
            label: property.title,
            detail: `${property.city} · ${property.address}`,
            to: `/broker/properties/${property.id}`,
            kind: 'נכס',
          });
          for (const unit of property.units ?? []) {
            next.push({
              id: `u-${unit.id}`,
              label: unit.unit_name || `יחידה ${unit.unit_number}`,
              detail: property.title,
              to: `/broker/properties/${property.id}?tab=units`,
              kind: 'יחידה',
            });
          }
        }
        for (const tenant of tenants) {
          next.push({
            id: `t-${tenant.id}`,
            label: tenant.full_name,
            detail: tenant.email || tenant.phone || 'שוכר',
            to: `/broker/tenants?tenant=${tenant.id}`,
            kind: 'שוכר',
          });
        }
        for (const lease of leases) {
          next.push({
            id: `l-${lease.id}`,
            label: lease.property_title || 'חוזה',
            detail: lease.unit_number ? `יחידה ${lease.unit_number}` : 'חוזה שכירות',
            to: `/broker/leases?lease=${lease.id}`,
            kind: 'חוזה',
          });
        }
        for (const client of clients) {
          next.push({
            id: `c-${client.id}`,
            label: client.full_name,
            detail: client.email || client.phone || 'לקוח',
            to: `/broker/clients`,
            kind: 'לקוח',
          });
        }
        for (const vendor of vendorPack.vendors) {
          next.push({
            id: `v-${vendor.id}`,
            label: vendor.name,
            detail: vendor.trade || vendor.phone || 'ספק',
            to: '/broker/vendors',
            kind: 'ספק',
          });
        }
        setHits(next);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return hits.slice(0, 20);
    return hits.filter((hit) => `${hit.label} ${hit.detail} ${hit.kind}`.toLowerCase().includes(q)).slice(0, 40);
  }, [hits, query]);

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = new URLSearchParams(params);
          if (draft.trim()) next.set('q', draft.trim());
          else next.delete('q');
          setParams(next);
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="חיפוש נכס, יחידה, שוכר, חוזה או לקוח"
          aria-label="חיפוש מרכזי"
        />
        <button type="submit" className="rounded-lg bg-primary px-4 text-sm font-semibold text-white">
          חיפוש
        </button>
      </form>
      {loading ? (
        <p className="text-sm text-muted-foreground">טוען נתונים מורשים...</p>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="לא נמצאו תוצאות" description="נסו שם נכס, שוכר או לקוח אחר." />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{query ? `תוצאות עבור ״${query}״` : 'רשומות אחרונות בטווח ההרשאה'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {filtered.map((hit) => (
              <Link
                key={hit.id}
                to={hit.to}
                className="flex items-center justify-between rounded-xl border border-border px-3 py-2 hover:bg-muted"
              >
                <span>
                  <span className="block text-sm font-semibold">{hit.label}</span>
                  <span className="text-xs text-muted-foreground">{hit.detail}</span>
                </span>
                <span className="text-xs text-primary">{hit.kind}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
