import { AlertTriangle, Calendar, Plus, RefreshCw, ScrollText } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { EntityLinkButton } from '../../components/broker/EntityLinkButton';
import { ExpiredActiveLeaseBanner } from '../../components/broker/ExpiredActiveLeaseBanner';
import { LeaseRenewalModal } from '../../components/broker/LeaseRenewalModal';
import { FutureLeaseActions } from '../../components/broker/FutureLeaseActions';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { GlobalPortfolioBanner } from '../../components/broker/GlobalPortfolioBanner';
import { StickyWorkspaceNav, type WorkspaceNavItem } from '../../components/ui/StickyWorkspaceNav';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { useFutureLeaseActivationRefresh } from '../../hooks/useActivateDueFutureLeases';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { filterLeasesByListFilter, leaseListStatus } from '../../lib/listFilterEngine';
import { parseLeaseListFilter, type LeaseListFilter } from '../../lib/workspaceFilterParams';
import { leaseNeedsAttention } from '../../lib/propertyWorkspace';
import { fetchAccessiblePropertyIds, fetchLeasesForProperties } from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { formatCurrency } from '../../lib/utils';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { KpiActiveFilterBar } from '../../components/dashboard/KpiActiveFilterBar';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { projectLeaseIncomeForecast } from '../../lib/reports/leaseIncomeForecast';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import type { Lease } from '../../types/domain';

type LeaseFilter = LeaseListFilter;

function formatDate(date: string) {
  return formatBusinessDate(date);
}

const leaseLabels = { active: 'פעיל', expired: 'פג תוקף', future: 'עתידי', ended: 'הסתיים', terminated: 'הופסק' };

function renewalBadge(lease: Lease) {
  if (!['active', 'expired'].includes(leaseListStatus(lease))) return null;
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
  useSetPageHeader('ניהול חוזים', undefined, { showRentVat: true });
  const { id } = useParams<{ id?: string }>();
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { openLease, openLeaseById, openTenantById, openUnitById } = useEntityDetail();
  const { formatLeaseRent, modeLabel } = useRentDisplay();
  const [searchParams, setSearchParams] = useSearchParams();
  const [leases, setLeases] = useState<Lease[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LeaseFilter>(() => parseLeaseListFilter(searchParams.get('filter')));
  const [renewLease, setRenewLease] = useState<Lease | null>(null);
  const openId = searchParams.get('open') ?? id;

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    setLoadError(false);
    fetchAccessiblePropertyIds(user.id, user.role)
      .then((propertyIds) => fetchLeasesForProperties(propertyIds, { includeInactive: true }))
      .then(setLeases)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated('lease', load);
  useFutureLeaseActivationRefresh(load);

  useEffect(() => {
    setFilter(parseLeaseListFilter(searchParams.get('filter')));
  }, [searchParams]);

  const applyFilter = (id: LeaseFilter) => {
    applyKpiFilter(() => {
      setFilter(id);
      const next = new URLSearchParams(searchParams);
      if (id === 'all') next.delete('filter');
      else next.set('filter', id);
      setSearchParams(next, { replace: true });
    });
  };

  const toggleLeaseFilter = (target: Exclude<LeaseFilter, 'all'>) => {
    toggleKpiFilter(filter, target, 'all', applyFilter);
  };

  const filterBannerLabel =
    filter === 'active'
      ? 'חוזים פעילים'
      : filter === 'renewal'
        ? 'לחידוש (סיום בטווח 90 יום)'
        : filter === 'expired'
          ? 'פג תוקף'
          : filter === 'ending'
            ? 'מסתיימים בתוך 90 יום'
          : filter === 'future'
            ? 'חוזים עתידיים'
            : filter === 'ended'
              ? 'חוזים שהסתיימו'
              : null;

  useEffect(() => {
    if (!openId || loading) return;
    const lease = leases.find((l) => l.id === openId);
    if (lease) openLease(lease);
    else void openLeaseById(openId);
  }, [openId, loading, leases, openLease, openLeaseById]);

  const active = useMemo(() => filterLeasesByListFilter(leases, 'active'), [leases]);
  const expiring = useMemo(() => filterLeasesByListFilter(leases, 'renewal'), [leases]);
  const ended = useMemo(() => filterLeasesByListFilter(leases, 'ended'), [leases]);
  const expiredActive = useMemo(
    () => filterLeasesByListFilter(leases, 'expired'),
    [leases],
  );
  const futureLeases = useMemo(() => filterLeasesByListFilter(leases, 'future'), [leases]);
  const endingSoon = useMemo(() => filterLeasesByListFilter(leases, 'ending'), [leases]);
  const incomeForecast = useMemo(() => projectLeaseIncomeForecast(leases, { monthsAhead: 6 }), [leases]);

  const filtered = useMemo(() => {
    let list = leases.filter((l) => {
      const q =
        l.tenant_name.includes(search) ||
        (l.property_title?.includes(search) ?? false) ||
        (l.unit_number?.includes(search) ?? false);
      return q;
    });
    if (filter !== 'all') list = filterLeasesByListFilter(list, filter);
    return [...list].sort((a, b) => a.end_date.localeCompare(b.end_date));
  }, [leases, search, filter]);

  const filterNavItems: WorkspaceNavItem[] = (
    [
      ['all', 'הכל'],
      ['active', 'פעילים'],
      ['renewal', 'לחידוש'],
      ['ended', 'לא פעילים'],
    ] as const
  ).map(([id, label]) => ({
    type: 'button' as const,
    key: id,
    label,
    active: filter === id,
    onClick: () => applyFilter(id),
  }));

  return (
    <>
    <div className="workspace-page-stack">
    {loadError && <p role="alert" className="text-destructive">טעינת החוזים נכשלה. רעננו לפני עריכה.</p>}
    {isDemoMode() ? (
      <p className="rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
        מצב הדגמה — החוזים במסך זה אינם נתוני פרודקשן.
      </p>
    ) : null}
    <ExpiredActiveLeaseBanner count={expiredActive.length} onFilterExpired={() => applyFilter('expired')} />
    <GlobalPortfolioBanner moduleLabel="חוזים" globalPath="/broker/leases" />
    {!loading && incomeForecast.some((point) => point.projectedIncome > 0) ? (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">הכנסה חוזית צפויה (6 חודשים)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-xs text-muted-foreground">
            חישוב מחוזים שמורים בלבד. זו אינה הכנסה שהתקבלה בפועל ואינה תחזית מחידוש שלא אושר.
          </p>
          <ul className="grid gap-2 sm:grid-cols-3">
            {incomeForecast.map((point) => (
              <li key={point.monthKey} className="rounded-xl border border-border/80 px-3 py-2 text-sm">
                <p className="font-medium">{point.labelHe}</p>
                <p>{formatCurrency(point.projectedIncome)}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    ) : null}
    <BrokerWorkspaceShell
      scope="global"
      actions={
        <Button onClick={() => openQuickAdd('lease')}>
          <Plus className="h-4 w-4" />
          חוזה חדש
        </Button>
      }
      kpis={
        <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="חוזים פעילים"
            value={active.length}
            icon={ScrollText}
            color="#3b82f6"
            loading={loading}
            active={filter === 'active'}
            onClick={() => toggleLeaseFilter('active')}
          />
          <StatCard
            label="לחידוש (סיום בטווח 90 יום)"
            value={expiring.length}
            icon={RefreshCw}
            color="#f59e0b"
            loading={loading}
            active={filter === 'renewal'}
            onClick={() => toggleLeaseFilter('renewal')}
          />
          <StatCard
            label="פג תוקף (פעיל)"
            value={expiredActive.length}
            icon={AlertTriangle}
            color="#ef4444"
            loading={loading}
            active={filter === 'expired'}
            onClick={() => toggleLeaseFilter('expired')}
          />
          <StatCard
            label="מסתיימים בתוך 90 יום"
            value={endingSoon.length}
            icon={RefreshCw}
            color="#f59e0b"
            loading={loading}
            active={filter === 'ending'}
            onClick={() => toggleLeaseFilter('ending')}
          />
          <StatCard
            label="עתידיים"
            value={futureLeases.length}
            icon={Calendar}
            color="#8b5cf6"
            loading={loading}
            active={filter === 'future'}
            onClick={() => toggleLeaseFilter('future')}
          />
          <StatCard
            label="הסתיימו"
            value={ended.length}
            icon={Calendar}
            color="#64748b"
            loading={loading}
            active={filter === 'ended'}
            onClick={() => toggleLeaseFilter('ended')}
          />
        </StatCardGrid>
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="חיפוש שוכר, נכס או יחידה..."
      filters={<StickyWorkspaceNav sticky={false} items={filterNavItems} ariaLabel="סינון חוזים" className="w-full border-0 bg-transparent p-0 shadow-none" />}
      loading={loading}
      empty={
        filtered.length === 0
          ? {
              icon: ScrollText,
              title: 'אין חוזים להצגה',
              description: 'צרו חוזה חדש או שנו את הסינון',
              actionLabel: 'חוזה חדש',
              onAction: () => openQuickAdd('lease'),
            }
          : null
      }
    >
      {filterBannerLabel ? (
        <KpiActiveFilterBar label={filterBannerLabel} onClear={() => applyFilter('all')} className="mb-2" />
      ) : null}
      <FutureLeaseActions leases={leases} onChanged={load} />
      {filtered.length > 0 ? (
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
                    <Badge variant={leaseListStatus(lease) === 'active' ? 'success' : 'outline'}>
                      {leaseLabels[leaseListStatus(lease)]}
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
                    <Link
                      to={`/broker/lease-import?annexFor=${encodeURIComponent(lease.id)}`}
                      className="inline-flex items-center rounded-lg border border-border px-3 py-1.5 text-sm"
                    >
                      העלאת נספח
                    </Link>
                    {leaseListStatus(lease) === 'active' && leaseNeedsAttention(lease.end_date) && (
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
                          to={`/broker/properties/${lease.property_id}?tab=leases`}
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
                        <Badge variant={leaseListStatus(lease) === 'active' ? 'success' : 'outline'}>
                          {leaseLabels[leaseListStatus(lease)]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Link
                            to={`/broker/lease-import?annexFor=${encodeURIComponent(lease.id)}`}
                            className="text-xs text-primary underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            נספח
                          </Link>
                          {leaseListStatus(lease) === 'active' && leaseNeedsAttention(lease.end_date) ? (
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
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
      ) : null}
    </BrokerWorkspaceShell>
    </div>

    <LeaseRenewalModal
      lease={renewLease}
      open={Boolean(renewLease)}
      onClose={() => setRenewLease(null)}
      onRenewed={load}
    />
  </>
  );
}
