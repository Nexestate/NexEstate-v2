import { Building2, Calendar, FileUp, Plus, ScrollText, UserMinus, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { canAccessAiLeaseImport } from '../../lib/roles';
import { countImportDrafts, leaseImportHref } from '../../lib/aiLease/leaseImportEntry';
import { loadAiLeaseQueueMeta } from '../../lib/aiLease/queueMetaStore';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { countTenantRowsByFilter, filterLeasesByListFilter } from '../../lib/listFilterEngine';
import { leasesRequiringAttention } from '../../lib/brokerMetrics';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { formatBusinessDate } from '../../lib/datetimeIl';
import {
  parseLeaseListFilter,
  parseTenantListFilter,
  type LeaseListFilter,
} from '../../lib/workspaceFilterParams';
import { EntityLinkButton } from './EntityLinkButton';
import { Badge } from '../ui/Badge';
import { BrokerWorkspaceShell } from './BrokerWorkspaceShell';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { Button } from '../ui/Button';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { tenantsNeedingDocuments } from '../../lib/propertyWorkspace';
import { fetchAccessiblePropertyIds, fetchLeasesForProperties, fetchTenantsForProperties } from '../../lib/services';
import { tenantMatchesProperty } from '../../lib/tenantListAggregation';
import { TenantCrmTable } from './TenantCrmTable';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import {
  buildTenantListRows,
  matchesTenantListFilter,
  sortTenantListRows,
  TENANT_LIST_FILTER_LABELS,
  tenantListSearchMatch,
  type TenantListFilterId,
  type TenantSortKey,
} from '../../lib/tenantListViewModel';
import { formatCurrency } from '../../lib/utils';
import type { Lease, Tenant } from '../../types/domain';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { KpiActiveFilterBar } from '../dashboard/KpiActiveFilterBar';

const TENANT_PAGE_SIZE = 25;

function formatDate(date: string) {
  return formatBusinessDate(date);
}

type PropertyTenantsSectionProps = {
  /** When set, list is scoped to this property (used on property detail). */
  propertyId?: string;
  /** Property workspace: dedicated tab — no secondary שוכרים/חוזים nav. */
  view?: 'tenants' | 'leases';
};

export function PropertyTenantsSection({ propertyId, view }: PropertyTenantsSectionProps) {
  useSetPageHeader(
    propertyId ? undefined : 'ניהול שוכרים',
    propertyId ? undefined : 'כל השוכרים בנכסים המורשים',
  );
  const { user } = useAuth();
  const { openQuickAdd } = useQuickAdd();
  const { openLease, openTenant, openLeaseById, openTenantById, openUnitById } = useEntityDetail();
  const { formatLeaseRent, modeLabel, showIncludingVat } = useRentDisplay();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tenantFilter, setTenantFilter] = useState<TenantListFilterId>(() =>
    parseTenantListFilter(searchParams.get('tenantFilter')),
  );
  const [leaseFilter, setLeaseFilter] = useState<LeaseListFilter>(() =>
    parseLeaseListFilter(searchParams.get('filter')),
  );
  const [tenantSort, setTenantSort] = useState<TenantSortKey>('name');
  const [tenantPage, setTenantPage] = useState(1);
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const canImport = Boolean(user?.role && canAccessAiLeaseImport(user.role));
  const importDraftCount = useMemo(
    () => (user?.id && canImport ? countImportDrafts(loadAiLeaseQueueMeta(user.id), propertyId) : 0),
    [canImport, propertyId, user?.id],
  );
  const openId = searchParams.get('open');
  const attentionFilter = searchParams.get('attention');
  const listParam = searchParams.get('list');
  const section: 'tenants' | 'leases' = view
    ? view
    : propertyId
      ? listParam === 'leases' || attentionFilter === 'renewal'
        ? 'leases'
        : 'tenants'
      : 'tenants';
  const docsAttention = attentionFilter === 'docs';
  const [search, setSearch] = useState('');
  const [leases, setLeases] = useState<Lease[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    fetchAccessiblePropertyIds(user.id, user.role)
      .then((propertyIds) =>
        Promise.all([
          fetchLeasesForProperties(propertyIds),
          fetchTenantsForProperties(propertyIds, user.id),
        ]),
      )
      .then(([l, t]) => {
        setLeases(l);
        setTenants(t);
      })
      .catch((err) => {
        console.error('[PropertyTenantsSection] load failed', err);
      })
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated(['lease', 'tenant'], load);

  useEffect(() => {
    setTenantFilter(parseTenantListFilter(searchParams.get('tenantFilter')));
    setLeaseFilter(parseLeaseListFilter(searchParams.get('filter')));
  }, [searchParams]);

  const applyTenantFilter = (id: TenantListFilterId) => {
    applyKpiFilter(() => {
      setTenantFilter(id);
      const next = new URLSearchParams(searchParams);
      if (id === 'all') next.delete('tenantFilter');
      else next.set('tenantFilter', id);
      setSearchParams(next, { replace: true });
    });
  };

  const applyLeaseFilter = (id: LeaseListFilter) => {
    applyKpiFilter(() => {
      setLeaseFilter(id);
      const next = new URLSearchParams(searchParams);
      if (id === 'all') next.delete('filter');
      else next.set('filter', id);
      setSearchParams(next, { replace: true });
    });
  };

  const scopedTenants = useMemo(
    () => tenants.filter((t) => tenantMatchesProperty(t, propertyId)),
    [tenants, propertyId],
  );

  const tenantKpis = useMemo(
    () => ({
      all: countTenantRowsByFilter(scopedTenants, leases, 'all', showIncludingVat),
      active: countTenantRowsByFilter(scopedTenants, leases, 'active', showIncludingVat),
      ending: countTenantRowsByFilter(scopedTenants, leases, 'ending', showIncludingVat),
      no_lease: countTenantRowsByFilter(scopedTenants, leases, 'no_lease', showIncludingVat),
      ended: countTenantRowsByFilter(scopedTenants, leases, 'ended', showIncludingVat),
    }),
    [scopedTenants, leases, showIncludingVat],
  );

  const scopedLeases = useMemo(
    () => leases.filter((l) => !propertyId || l.property_id === propertyId),
    [leases, propertyId],
  );

  const leaseKpis = useMemo(() => {
    const active = scopedLeases.filter((l) => l.is_active);
    const renewal = leasesRequiringAttention(scopedLeases);
    return {
      active: active.length,
      renewal: renewal.length,
      expired: active.filter((l) => daysUntilDate(l.end_date) < 0).length,
      ended: scopedLeases.filter((l) => !l.is_active).length,
      future: filterLeasesByListFilter(scopedLeases, 'future').length,
    };
  }, [scopedLeases]);

  const filteredLeases = useMemo(() => {
    let list = leases.filter((l) => {
      const matchesSearch =
        l.tenant_name.includes(search) ||
        (l.property_title?.includes(search) ?? false) ||
        (l.unit_number?.includes(search) ?? false);
      const matchesProperty = !propertyId || l.property_id === propertyId;
      return matchesSearch && matchesProperty;
    });
    if (attentionFilter === 'renewal') {
      list = filterLeasesByListFilter(list, 'renewal');
    } else if (leaseFilter !== 'all') {
      list = filterLeasesByListFilter(list, leaseFilter);
    }
    return list;
  }, [leases, search, propertyId, attentionFilter, leaseFilter]);

  const tenantCrmRows = useMemo(() => {
    const scoped = tenants.filter((t) => tenantMatchesProperty(t, propertyId));
    const rows = buildTenantListRows(scoped, leases, showIncludingVat);
    return rows
    .filter((row) => tenantListSearchMatch(row, search))
    .filter((row) => matchesTenantListFilter(row, tenantFilter))
    .filter((row) => {
      if (!docsAttention) return true;
      const needing = new Set(tenantsNeedingDocuments(scoped).map((t) => t.id));
      return needing.has(row.tenant.id);
    });
  }, [tenants, leases, propertyId, search, tenantFilter, docsAttention, showIncludingVat]);

  const sortedTenantRows = useMemo(
    () => sortTenantListRows(tenantCrmRows, tenantSort, tenantSort === 'rent'),
    [tenantCrmRows, tenantSort],
  );

  useEffect(() => {
    setTenantPage(1);
  }, [search, tenantFilter, tenantSort, propertyId]);

  useEffect(() => {
    if (!openId || loading) return;
    const tenant = tenants.find((t) => t.id === openId);
    if (tenant) {
      openTenant(tenant);
      return;
    }
    const lease = leases.find((l) => l.id === openId);
    if (lease) {
      openLease(lease);
      return;
    }
    void openTenantById(openId).then(() => openLeaseById(openId));
  }, [openId, loading, leases, tenants, openLease, openTenant, openTenantById, openLeaseById]);

  const tenantFilters =
    section === 'tenants' ? (
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TENANT_LIST_FILTER_LABELS) as TenantListFilterId[]).map((id) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={tenantFilter === id ? 'default' : 'outline'}
            onClick={() => applyTenantFilter(id)}
          >
            {TENANT_LIST_FILTER_LABELS[id]}
          </Button>
        ))}
      </div>
    ) : undefined;

  return (
  <>
      {attentionFilter === 'renewal' && propertyId && (
        <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          מציג חוזים שפגו או מסתיימים בתוך 90 יום — בחרו חוזה מהרשימה לפרטים ולעריכה.
        </div>
      )}

      {docsAttention && propertyId && (
        <div className="mb-4 rounded-xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm">
          מציג שוכרים פעילים שחסרים להם מסמכים — לחצו על שורה לפתיחת כרטיס השוכר והשלמת הרשימה.
        </div>
      )}

    <BrokerWorkspaceShell
      scope={propertyId ? 'property' : 'global'}
      scopeDescription={
        propertyId
          ? section === 'leases'
            ? 'חוזים בנכס זה בלבד'
            : 'שוכרים בנכס זה בלבד'
          : undefined
      }
      actions={
        section === 'tenants' ? (
          <Button size="sm" onClick={() => openQuickAdd('tenant', propertyId ? { propertyId } : undefined)}>
            <Plus className="h-4 w-4" />
            הוסף שוכר
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2" data-testid="lease-list-actions">
            <Button size="sm" onClick={() => openQuickAdd('lease', propertyId ? { propertyId } : undefined)}>
              <Plus className="h-4 w-4" />
              חוזה חדש
            </Button>
            {canImport ? (
              <>
                <Link
                  to={leaseImportHref({ propertyId, returnTo })}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
                >
                  <FileUp className="h-4 w-4" aria-hidden />
                  ייבוא חוזה
                </Link>
                <Link
                  to={leaseImportHref({ propertyId, returnTo, view: 'drafts' })}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
                >
                  טיוטות ייבוא
                  {importDraftCount > 0 ? (
                    <Badge variant="warning" aria-label={`${importDraftCount} טיוטות`}>
                      {importDraftCount}
                    </Badge>
                  ) : null}
                </Link>
              </>
            ) : null}
          </div>
        )
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={section === 'leases' ? 'חיפוש חוזה...' : 'חיפוש שוכר, נכס, יחידה, טלפון...'}
      filters={tenantFilters}
      loading={loading}
      kpis={
        section === 'tenants' ? (
          <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label='סה"כ שורות' value={tenantKpis.all} icon={Users} color="#8b5cf6" loading={loading} active={tenantFilter === 'all'} onClick={() => applyTenantFilter('all')} />
            <StatCard label="עם חוזה פעיל" value={tenantKpis.active} icon={UserPlus} color="#10b981" loading={loading} active={tenantFilter === 'active'} onClick={() => toggleKpiFilter(tenantFilter, 'active', 'all', applyTenantFilter)} />
            <StatCard label="לקראת סיום" value={tenantKpis.ending} icon={Calendar} color="#f59e0b" loading={loading} active={tenantFilter === 'ending'} onClick={() => toggleKpiFilter(tenantFilter, 'ending', 'all', applyTenantFilter)} />
            <StatCard label="ללא חוזה פעיל" value={tenantKpis.no_lease} icon={UserMinus} color="#3b82f6" loading={loading} active={tenantFilter === 'no_lease'} onClick={() => toggleKpiFilter(tenantFilter, 'no_lease', 'all', applyTenantFilter)} />
            <StatCard label="לשעבר" value={tenantKpis.ended} icon={Users} color="#64748b" loading={loading} active={tenantFilter === 'ended'} onClick={() => toggleKpiFilter(tenantFilter, 'ended', 'all', applyTenantFilter)} />
          </StatCardGrid>
        ) : section === 'leases' ? (
          <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="פעילים" value={leaseKpis.active} icon={ScrollText} color="#3b82f6" loading={loading} active={leaseFilter === 'active'} onClick={() => toggleKpiFilter(leaseFilter, 'active', 'all', applyLeaseFilter)} />
            <StatCard label="לטיפול (90 יום)" value={leaseKpis.renewal} icon={Calendar} color="#f59e0b" loading={loading} active={leaseFilter === 'renewal'} onClick={() => toggleKpiFilter(leaseFilter, 'renewal', 'all', applyLeaseFilter)} />
            <StatCard label="פג תוקף" value={leaseKpis.expired} icon={ScrollText} color="#ef4444" loading={loading} active={leaseFilter === 'expired'} onClick={() => toggleKpiFilter(leaseFilter, 'expired', 'all', applyLeaseFilter)} />
            <StatCard label="עתידיים" value={leaseKpis.future} icon={Calendar} color="#8b5cf6" loading={loading} active={leaseFilter === 'future'} onClick={() => toggleKpiFilter(leaseFilter, 'future', 'all', applyLeaseFilter)} />
            <StatCard label="הסתיימו" value={leaseKpis.ended} icon={ScrollText} color="#64748b" loading={loading} active={leaseFilter === 'ended'} onClick={() => toggleKpiFilter(leaseFilter, 'ended', 'all', applyLeaseFilter)} />
          </StatCardGrid>
        ) : null
      }
    >
      {section === 'tenants' && tenantFilter !== 'all' ? (
        <KpiActiveFilterBar
          label={TENANT_LIST_FILTER_LABELS[tenantFilter]}
          onClear={() => applyTenantFilter('all')}
          className="mb-2"
        />
      ) : null}
      {section === 'leases' && leaseFilter !== 'all' ? (
        <KpiActiveFilterBar
          label={
            leaseFilter === 'active'
              ? 'חוזים פעילים'
              : leaseFilter === 'renewal'
                ? 'חוזים לטיפול'
                : leaseFilter === 'expired'
                  ? 'חוזים שפג תוקף'
                  : leaseFilter === 'future'
                    ? 'חוזים עתידיים'
                    : 'חוזים שהסתיימו'
          }
          onClear={() => applyLeaseFilter('all')}
          className="mb-2"
        />
      ) : null}

      {section === 'leases' && (propertyId || view === 'leases') && (
        <>
          <div className="space-y-3 md:hidden">
            {filteredLeases.map((lease) => (
              <div
                key={lease.id}
                role="button"
                tabIndex={0}
                className="elevation-card cursor-pointer rounded-2xl border border-border/90 bg-card/95 p-4"
                onClick={() => openLease(lease)}
              >
                <div className="mb-2 flex items-start justify-between">
                  <p className="font-medium">{lease.tenant_name}</p>
                  <Badge variant={lease.is_active ? 'success' : 'outline'}>
                    {lease.is_active ? 'פעיל' : 'לא פעיל'}
                  </Badge>
                </div>
                {!propertyId && (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5" />
                    {lease.property_title} • יחידה {lease.unit_number}
                  </p>
                )}
                {propertyId && (
                  <p className="text-sm text-muted-foreground">יחידה {lease.unit_number}</p>
                )}
                <p className="mt-1 text-lg font-bold text-primary">
                  {formatLeaseRent(lease)}/חודש
                </p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
                </p>
                <Link
                  to={leaseImportHref({ annexFor: lease.id, propertyId: lease.property_id, returnTo })}
                  className="mt-2 inline-flex text-sm text-primary hover:underline"
                  onClick={(event) => event.stopPropagation()}
                >
                  העלאת נספח
                </Link>
              </div>
            ))}
          </div>

          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>שוכר</TableHead>
                  {!propertyId && <TableHead>נכס</TableHead>}
                  <TableHead>יחידה</TableHead>
                  <TableHead>שכ&quot;ד ({modeLabel})</TableHead>
                  <TableHead>פיקדון</TableHead>
                  <TableHead>תקופה</TableHead>
                  <TableHead>סטטוס</TableHead>
                  <TableHead>נספח</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeases.map((lease) => (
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
                    {!propertyId && (
                      <TableCell>
                        <Link
                          to={`/broker/properties/${lease.property_id}?tab=leases`}
                          className="text-primary hover:underline"
                        >
                          {lease.property_title}
                        </Link>
                      </TableCell>
                    )}
                    <TableCell>
                      {lease.unit_id ? (
                        <EntityLinkButton onClick={() => void openUnitById(lease.property_id, lease.unit_id!)}>
                          {lease.unit_number}
                        </EntityLinkButton>
                      ) : (
                        lease.unit_number
                      )}
                    </TableCell>
                    <TableCell className="font-medium text-primary">
                      {formatLeaseRent(lease)}
                    </TableCell>
                    <TableCell>{lease.deposit ? formatCurrency(lease.deposit) : '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={lease.is_active ? 'success' : 'outline'}>
                        {lease.is_active ? 'פעיל' : 'לא פעיל'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Link
                        to={leaseImportHref({ annexFor: lease.id, propertyId: lease.property_id, returnTo })}
                        className="text-sm text-primary hover:underline"
                        onClick={(event) => event.stopPropagation()}
                      >
                        העלאת נספח
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {section === 'tenants' && (
        <TenantCrmTable
          rows={sortedTenantRows}
          modeLabel={modeLabel}
          propertyId={propertyId}
          openId={openId}
          sortKey={tenantSort}
          onSortKeyChange={setTenantSort}
          page={tenantPage}
          pageSize={TENANT_PAGE_SIZE}
          onPageChange={setTenantPage}
          onOpenTenant={(tenant) => {
            if (tenant.id.startsWith('__unit__') && tenant.property_id && tenant.unit_id) {
              void openUnitById(tenant.property_id, tenant.unit_id);
              return;
            }
            openTenant(tenant);
          }}
          onOpenUnit={(pid, uid) => void openUnitById(pid, uid)}
        />
      )}
    </BrokerWorkspaceShell>
  </>
  );
}
