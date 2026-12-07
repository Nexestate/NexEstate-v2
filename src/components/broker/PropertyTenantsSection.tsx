import { Building2, Calendar, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EntityLinkButton } from './EntityLinkButton';
import { Badge } from '../ui/Badge';
import { FilterBar } from '../ui/FilterBar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { Button } from '../ui/Button';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { leaseNeedsAttention, tenantsNeedingDocuments } from '../../lib/propertyWorkspace';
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

const TENANT_PAGE_SIZE = 25;

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('he-IL');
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
  const [searchParams] = useSearchParams();
  const [tenantFilter, setTenantFilter] = useState<TenantListFilterId>('all');
  const [tenantSort, setTenantSort] = useState<TenantSortKey>('name');
  const [tenantPage, setTenantPage] = useState(1);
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
      list = list.filter((l) => l.is_active && leaseNeedsAttention(l.end_date));
    }
    return list;
  }, [leases, search, propertyId, attentionFilter]);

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

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        {section === 'tenants' && (
          <Button
            size="sm"
            onClick={() => openQuickAdd('tenant', propertyId ? { propertyId } : undefined)}
          >
            <Plus className="h-4 w-4" />
            הוסף שוכר
          </Button>
        )}
        {section === 'leases' && (
          <Button
            size="sm"
            onClick={() => openQuickAdd('lease', propertyId ? { propertyId } : undefined)}
          >
            <Plus className="h-4 w-4" />
            חוזה חדש
          </Button>
        )}
      </div>

      {attentionFilter === 'renewal' && propertyId && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          מציג חוזים שפגו או מסתיימים בתוך 90 יום — בחרו חוזה מהרשימה לפרטים ולעריכה.
        </div>
      )}

      {docsAttention && propertyId && (
        <div className="rounded-xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm">
          מציג שוכרים פעילים שחסרים להם מסמכים — לחצו על שורה לפתיחת כרטיס השוכר והשלמת הרשימה.
        </div>
      )}

      <div className="dashboard-section space-y-4">
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder={section === 'leases' ? 'חיפוש חוזה...' : 'חיפוש שוכר, נכס, יחידה, טלפון...'}
      >
        {section === 'tenants' && (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TENANT_LIST_FILTER_LABELS) as TenantListFilterId[]).map((id) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={tenantFilter === id ? 'default' : 'outline'}
                onClick={() => setTenantFilter(id)}
              >
                {TENANT_LIST_FILTER_LABELS[id]}
              </Button>
            ))}
          </div>
        )}
      </FilterBar>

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
      </div>
    </div>
  );
}
