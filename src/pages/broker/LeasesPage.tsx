import { AlertTriangle, Calendar, Plus, RefreshCw, ScrollText } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { EntityLinkButton } from '../../components/broker/EntityLinkButton';
import { LeaseRenewalModal } from '../../components/broker/LeaseRenewalModal';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FilterBar } from '../../components/ui/FilterBar';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { leasesRequiringAttention } from '../../lib/brokerMetrics';
import { leaseNeedsAttention } from '../../lib/propertyWorkspace';
import { fetchAccessiblePropertyIds, fetchLeasesForProperties } from '../../lib/services';
import { formatCurrency } from '../../lib/utils';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import type { Lease } from '../../types/domain';

type LeaseFilter = 'all' | 'active' | 'renewal' | 'ended';

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('he-IL');
}

function renewalBadge(lease: Lease) {
  if (!lease.is_active) return null;
  const days = daysUntilDate(lease.end_date);
  if (days < 0) {
    return (
      <Badge variant="destructive" className="ms-2">
        פג
      </Badge>
    );
  }
  if (days <= 90) {
    return (
      <Badge variant="warning" className="ms-2">
        {days} ימים
      </Badge>
    );
  }
  return null;
}

export function LeasesPage() {
  useSetPageHeader('חוזי שכירות', 'מעקב, תפוגה וחידושים');
  const { id } = useParams<{ id?: string }>();
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { openLease, openLeaseById, openTenantById, openUnitById } = useEntityDetail();
  const { formatLeaseRent, modeLabel } = useRentDisplay();
  const [searchParams, setSearchParams] = useSearchParams();
  const [leases, setLeases] = useState<Lease[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LeaseFilter>(
    (searchParams.get('filter') as LeaseFilter) || 'all',
  );
  const [renewLease, setRenewLease] = useState<Lease | null>(null);
  const openId = searchParams.get('open') ?? id;

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    fetchAccessiblePropertyIds(user.id, user.role)
      .then((propertyIds) => fetchLeasesForProperties(propertyIds))
      .then(setLeases)
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated('lease', load);

  useEffect(() => {
    const f = searchParams.get('filter') as LeaseFilter | null;
    if (f && ['active', 'renewal', 'ended'].includes(f)) setFilter(f);
  }, [searchParams]);

  const applyFilter = (id: LeaseFilter) => {
    setFilter(id);
    const next = new URLSearchParams(searchParams);
    if (id === 'all') next.delete('filter');
    else next.set('filter', id);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!openId || loading) return;
    const lease = leases.find((l) => l.id === openId);
    if (lease) openLease(lease);
    else void openLeaseById(openId);
  }, [openId, loading, leases, openLease, openLeaseById]);

  const active = useMemo(() => leases.filter((l) => l.is_active), [leases]);
  const expiring = useMemo(() => leasesRequiringAttention(leases), [leases]);
  const ended = useMemo(() => leases.filter((l) => !l.is_active), [leases]);

  const filtered = useMemo(() => {
    let list = leases.filter((l) => {
      const q =
        l.tenant_name.includes(search) ||
        (l.property_title?.includes(search) ?? false) ||
        (l.unit_number?.includes(search) ?? false);
      return q;
    });
    if (filter === 'active') list = list.filter((l) => l.is_active);
    if (filter === 'renewal') list = list.filter((l) => l.is_active && leaseNeedsAttention(l.end_date));
    if (filter === 'ended') list = list.filter((l) => !l.is_active);
    return [...list].sort((a, b) => a.end_date.localeCompare(b.end_date));
  }, [leases, search, filter]);

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="חוזי שכירות"
        description="ניהול חוזים, מעקב תפוגה וחידושים — נתונים חיים מכל הנכסים"
        action={
          <Button onClick={() => openQuickAdd('lease')}>
            <Plus className="h-4 w-4" />
            חוזה חדש
          </Button>
        }
      />

      <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="חוזים פעילים" value={active.length} icon={ScrollText} color="#3b82f6" />
        <StatCard
          label="לחידוש (90 יום)"
          value={expiring.length}
          icon={RefreshCw}
          color="#f59e0b"
          to="/broker/leases?filter=renewal"
        />
        <StatCard
          label="פג תוקף / דחוף"
          value={expiring.filter((l) => daysUntilDate(l.end_date) < 0).length}
          icon={AlertTriangle}
          color="#ef4444"
        />
        <StatCard label="הסתיימו" value={ended.length} icon={Calendar} color="#64748b" />
      </StatCardGrid>

      <div className="dashboard-section space-y-4">
        <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש שוכר, נכס או יחידה...">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'הכל'],
                ['active', 'פעילים'],
                ['renewal', 'לחידוש'],
                ['ended', 'לא פעילים'],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={filter === id ? 'default' : 'outline'}
                onClick={() => applyFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </FilterBar>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="אין חוזים להצגה"
            description="צרו חוזה חדש או שנו את הסינון"
            actionLabel="חוזה חדש"
            onAction={() => openQuickAdd('lease')}
          />
        ) : (
          <>
            <div className="grid gap-4 lg:hidden">
              {filtered.map((lease) => (
                <div
                  key={lease.id}
                  className="rounded-2xl border border-border/90 bg-card/90 p-4 elevation-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{lease.tenant_name}</p>
                      <p className="text-meta text-sm">
                        {lease.property_title} · יחידה {lease.unit_number}
                      </p>
                    </div>
                    <Badge variant={lease.is_active ? 'success' : 'outline'}>
                      {lease.is_active ? 'פעיל' : 'לא פעיל'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-lg font-bold text-primary">{formatLeaseRent(lease)}/חודש</p>
                  <p className="text-meta text-xs">
                    {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
                    {renewalBadge(lease)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => openLease(lease)}>
                      פרטים
                    </Button>
                    {lease.is_active && leaseNeedsAttention(lease.end_date) && (
                      <Button type="button" size="sm" onClick={() => setRenewLease(lease)}>
                        חידוש
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>שוכר</TableHead>
                    <TableHead>נכס</TableHead>
                    <TableHead>יחידה</TableHead>
                    <TableHead>שכ&quot;ד ({modeLabel})</TableHead>
                    <TableHead>פיקדון</TableHead>
                    <TableHead>תקופה</TableHead>
                    <TableHead>סטטוס</TableHead>
                    <TableHead className="w-36" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((lease) => (
                    <TableRow
                      key={lease.id}
                      className={`cursor-pointer ${openId === lease.id ? 'bg-primary/5 ring-1 ring-primary/30' : ''}`}
                      onClick={() => openLease(lease)}
                    >
                      <TableCell className="font-medium">
                        <EntityLinkButton onClick={() => void openTenantById(lease.tenant_id)}>
                          {lease.tenant_name}
                        </EntityLinkButton>
                      </TableCell>
                      <TableCell>
                        <Link
                          to={`/broker/properties/${lease.property_id}?tab=tenants`}
                          className="text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {lease.property_title}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {lease.unit_id ? (
                          <EntityLinkButton
                            onClick={() => void openUnitById(lease.property_id, lease.unit_id!)}
                          >
                            {lease.unit_number}
                          </EntityLinkButton>
                        ) : (
                          lease.unit_number
                        )}
                      </TableCell>
                      <TableCell className="font-medium text-primary">{formatLeaseRent(lease)}</TableCell>
                      <TableCell>{lease.deposit ? formatCurrency(lease.deposit) : '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
                        {renewalBadge(lease)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={lease.is_active ? 'success' : 'outline'}>
                          {lease.is_active ? 'פעיל' : 'לא פעיל'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {lease.is_active && leaseNeedsAttention(lease.end_date) ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenewLease(lease);
                            }}
                          >
                            חידוש
                          </Button>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>

      <LeaseRenewalModal
        lease={renewLease}
        open={Boolean(renewLease)}
        onClose={() => setRenewLease(null)}
      />
    </div>
  );
}