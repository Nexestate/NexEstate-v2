import { Building2, Bookmark, Layers, LayoutGrid, Pencil, Plus, Wrench } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { UnitMarketingButton } from './UnitMarketingButton';
import {
  globalUnitsFilterHref,
  parseUnitStatusFilter,
  propertyUnitsFilterHref,
} from '../../lib/workspaceFilterParams';
import { UnitFormModal, type UnitFormValues } from '../../components/property/UnitFormModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { BrokerWorkspaceShell } from './BrokerWorkspaceShell';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useAuth } from '../../contexts/AuthContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { attachTenantToUnit, fetchAccessibleProperties, fetchLeasesForProperties, fetchTenants, fetchTenantsForProperties, updateUnit } from '../../lib/services';
import { deriveUnitOccupancy, occupancyLabelHe } from '../../lib/occupancyModel';
import type { Lease } from '../../types/domain';
import { prepareTenantsForUnitPicker } from '../../lib/tenantPicker';
import { groupOccupiedUnitsByTenant, unitShowsTenant } from '../../lib/unitOccupancy';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { useBrokerActiveLeases } from '../../hooks/useBrokerActiveLeases';
import { activeLeaseForUnit } from '../../lib/rentDisplayAggregates';
import { leaseDisplayTerms, sumDisplayRent, unitRentTermsWithoutLease } from '../../lib/rentVat';
import { formatCurrency } from '../../lib/utils';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import type { PropertyUnit, PropertyWithUnits, Tenant, UnitStatus } from '../../types/domain';
import { UNIT_STATUS_LABELS } from '../../types/domain';
import { EntityLinkButton } from '../../components/broker/EntityLinkButton';
import { ManagedUnitCard } from '../../components/broker/ManagedUnitCard';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { scrollToWorkspaceResults } from '../../lib/workspaceScroll';

const STATUS_VARIANT: Record<string, 'success' | 'primary' | 'warning' | 'outline'> = {
  occupied: 'success',
  available: 'primary',
  maintenance: 'warning',
  reserved: 'outline',
};

export interface ManagedUnitsSectionProps {
  /** When set — property workspace scope (no sidebar duplicate context). */
  propertyId?: string;
}

export function ManagedUnitsSection({ propertyId: scopedPropertyId }: ManagedUnitsSectionProps) {
  const { user } = useAuth();
  const { leases: activeLeases } = useBrokerActiveLeases(user?.id);
  const { formatUnitRent, showIncludingVat, modeLabel } = useRentDisplay();
  const { openQuickAdd } = useQuickAdd();
  const { openUnit, openUnitById, openTenantById, openLeaseById } = useEntityDetail();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyFilter = scopedPropertyId ?? searchParams.get('property');
  const openId = searchParams.get('open');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UnitStatus>(() =>
    parseUnitStatusFilter(searchParams.get('unitStatus')),
  );
  const [sortBy, setSortBy] = useState<'unit_number' | 'rent' | 'status'>('unit_number');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [loading, setLoading] = useState(true);
  const [properties, setProperties] = useState<PropertyWithUnits[]>([]);
  const [editingUnit, setEditingUnit] = useState<(PropertyUnit & { propertyTitle: string }) | null>(null);
  const [unitTenants, setUnitTenants] = useState<Tenant[]>([]);
  const [scopedLeases, setScopedLeases] = useState<Lease[]>([]);

  const load = useCallback(() => {
    if (!user?.id) return;
    setLoading(true);
    fetchAccessibleProperties(user.id, user.role).then((data) => {
      setProperties(data);
      const ids = data.map((property) => property.id);
      void fetchLeasesForProperties(ids)
        .then(setScopedLeases)
        .catch(() => setScopedLeases([]));
      setLoading(false);
    });
  }, [user?.id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  useEntityCreated(['property', 'unit'], load);

  const scopedPropertyMeta = useMemo(
    () => (propertyFilter ? properties.find((p) => p.id === propertyFilter) : undefined),
    [properties, propertyFilter],
  );

  const units = useMemo(
    () =>
      properties.flatMap((p) =>
        p.units.map((u) => ({
          ...u,
          propertyTitle: p.title,
        })),
      ),
    [properties],
  );

  const propertyScoped = useMemo(
    () => units.filter((u) => !propertyFilter || u.property_id === propertyFilter),
    [units, propertyFilter],
  );

  const occupiedCount = propertyScoped.filter((u) => u.unit_status === 'occupied').length;
  const availableCount = propertyScoped.filter((u) => u.unit_status === 'available').length;
  const reservedCount = propertyScoped.filter((u) => u.unit_status === 'reserved').length;
  const maintenanceCount = propertyScoped.filter((u) => u.unit_status === 'maintenance').length;

  useEffect(() => {
    setStatusFilter(parseUnitStatusFilter(searchParams.get('unitStatus')));
  }, [searchParams]);

  const applyStatusFilter = (status: 'all' | UnitStatus) => {
    setStatusFilter(status);
    const next = new URLSearchParams(searchParams);
    if (status === 'all') next.delete('unitStatus');
    else next.set('unitStatus', status);
    setSearchParams(next, { replace: true });
    scrollToWorkspaceResults();
  };

  const statLink = (status: 'all' | UnitStatus) => {
    if (scopedPropertyId) {
      if (status === 'all') return propertyUnitsFilterHref(scopedPropertyId);
      return propertyUnitsFilterHref(scopedPropertyId, status);
    }
    return globalUnitsFilterHref(propertyFilter, status);
  };

  const inContextUnits = Boolean(scopedPropertyId || propertyFilter);

  const statClick = (status: 'all' | UnitStatus) => () => applyStatusFilter(status);

  const filtered = useMemo(() => {
    let list = propertyScoped.filter((u) => {
      const matchesSearch =
        u.unit_number.includes(search) ||
        (u.unit_name?.includes(search) ?? false) ||
        u.propertyTitle.includes(search) ||
        (u.tenant_name?.includes(search) ?? false);
      return matchesSearch;
    });
    if (statusFilter !== 'all') list = list.filter((u) => u.unit_status === statusFilter);
    list = [...list].sort((a, b) => {
      if (sortBy === 'rent') return (b.monthly_rent ?? 0) - (a.monthly_rent ?? 0);
      if (sortBy === 'status') return a.unit_status.localeCompare(b.unit_status);
      return a.unit_number.localeCompare(b.unit_number, 'he', { numeric: true });
    });
    return list;
  }, [propertyScoped, search, statusFilter, sortBy]);

  const { groups: tenantGroups, unassigned: otherUnits } = useMemo(
    () => (propertyFilter ? groupOccupiedUnitsByTenant(filtered) : { groups: [], unassigned: filtered }),
    [filtered, propertyFilter],
  );

  const listForMainView = propertyFilter ? otherUnits : filtered;


  useEffect(() => {
    if (!openId || loading) return;
    const unit = units.find((u) => u.id === openId);
    if (unit) {
      openUnit({ ...unit, propertyTitle: unit.propertyTitle, property_id: unit.property_id });
      return;
    }
    if (propertyFilter) void openUnitById(propertyFilter, openId);
  }, [openId, units, loading, propertyFilter, openUnit, openUnitById]);

  useEffect(() => {
    if (!editingUnit?.property_id) {
      setUnitTenants([]);
      return;
    }
    if (!user?.id || !editingUnit?.property_id) return;
    void Promise.all([
      fetchTenantsForProperties([editingUnit.property_id], user.id),
      fetchTenants(user.id),
    ]).then(([scoped, all]) => setUnitTenants(prepareTenantsForUnitPicker([...scoped, ...all])));
  }, [editingUnit?.property_id, user?.id]);

  const handleUnitUpdate = async (values: UnitFormValues) => {
    if (!editingUnit || !user) return;
    const unit_status = values.tenant_id ? 'occupied' : values.unit_status;
    await updateUnit(editingUnit.id, {
      unit_number: values.unit_number.trim(),
      unit_name: values.unit_name.trim() || undefined,
      area_sqm: values.area_sqm ? Number(values.area_sqm) : undefined,
      monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : undefined,
      unit_status,
      floor: values.floor ? Number(values.floor) : undefined,
    });

    const needsAttach =
      Boolean(values.tenant_id) &&
      values.tenant_id !== editingUnit.tenant_id &&
      !editingUnit.lease_id;

    if (needsAttach) {
      const tenant = unitTenants.find((t) => t.id === values.tenant_id);
      if (tenant) {
        const start = new Date();
        const end = new Date(start);
        end.setFullYear(end.getFullYear() + 1);
        await attachTenantToUnit(user.id, {
          property_id: editingUnit.property_id,
          unit_id: editingUnit.id,
          tenant_id: tenant.id,
          tenant_name: tenant.full_name,
          start_date: start.toISOString().slice(0, 10),
          end_date: end.toISOString().slice(0, 10),
          monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : editingUnit.monthly_rent ?? 0,
        });
      }
    }

    notifyEntityCreated('unit');
    notifyEntityCreated('lease');
    setEditingUnit(null);
    load();
  };

  const unitFilters = (
    <>
          <select
            className="h-11 rounded-xl border border-border bg-muted/50 px-3 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | UnitStatus)}
            aria-label="סינון סטטוס"
          >
            <option value="all">כל הסטטוסים</option>
            {Object.entries(UNIT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="h-11 rounded-xl border border-border bg-muted/50 px-3 text-sm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'unit_number' | 'rent' | 'status')}
            aria-label="מיון"
          >
            <option value="unit_number">מיון: מספר יחידה</option>
            <option value="rent">מיון: שכ&quot;ד</option>
            <option value="status">מיון: סטטוס</option>
          </select>
    </>
  );

  return (
    <>
    <BrokerWorkspaceShell
      scope={scopedPropertyId ? 'property' : 'global'}
      scopeDescription={scopedPropertyId ? 'יחידות בנכס זה בלבד' : undefined}
      actions={
        <Button
          size="sm"
          onClick={() => {
            if (propertyFilter) openQuickAdd('unit', { propertyId: propertyFilter });
            else openQuickAdd('property');
          }}
        >
          <Plus className="h-4 w-4" />
          יחידה חדשה
        </Button>
      }
      kpis={
        <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            label="סה״כ יחידות"
            value={propertyScoped.length}
            icon={Layers}
            color="#8b5cf6"
            loading={loading}
            active={statusFilter === 'all'}
            to={inContextUnits ? undefined : statLink('all')}
            onClick={inContextUnits ? statClick('all') : undefined}
          />
          <StatCard
            label="תפוסות"
            value={occupiedCount}
            icon={Building2}
            color="#10b981"
            loading={loading}
            active={statusFilter === 'occupied'}
            to={inContextUnits ? undefined : statLink('occupied')}
            onClick={inContextUnits ? statClick('occupied') : undefined}
          />
          <StatCard
            label="פנויות"
            value={availableCount}
            icon={LayoutGrid}
            color="#3b82f6"
            loading={loading}
            active={statusFilter === 'available'}
            to={inContextUnits ? undefined : statLink('available')}
            onClick={inContextUnits ? statClick('available') : undefined}
          />
          <StatCard
            label="שמורות"
            value={reservedCount}
            icon={Bookmark}
            color="#6366f1"
            loading={loading}
            active={statusFilter === 'reserved'}
            to={inContextUnits ? undefined : statLink('reserved')}
            onClick={inContextUnits ? statClick('reserved') : undefined}
          />
          <StatCard
            label="בתחזוקה"
            value={maintenanceCount}
            icon={Wrench}
            color="#f59e0b"
            loading={loading}
            active={statusFilter === 'maintenance'}
            to={inContextUnits ? undefined : statLink('maintenance')}
            onClick={inContextUnits ? statClick('maintenance') : undefined}
          />
        </StatCardGrid>
      }
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="חיפוש יחידה, נכס או שוכר..."
      filters={unitFilters}
      showViewToggle={!propertyFilter}
      viewMode={view}
      onViewModeChange={setView}
      loading={loading}
    >
      <>
      {statusFilter !== 'all' ? (
        <p className="text-sm text-muted-foreground">
          מציג יחידות:{' '}
          <span className="font-medium text-foreground">{UNIT_STATUS_LABELS[statusFilter]}</span>
          {' · '}
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => applyStatusFilter('all')}
          >
            נקה סינון
          </button>
        </p>
      ) : null}
      <div className="hidden md:block space-y-8" data-workspace-results>
        {propertyFilter && tenantGroups.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">שוכרים ויחידות (לפי לקוח)</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>שוכר</TableHead>
                  <TableHead>יחידות</TableHead>
                  <TableHead>שטח</TableHead>
                  <TableHead>שכ&quot;ד כולל ({modeLabel})</TableHead>
                  <TableHead className="w-40" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenantGroups.map((group) => (
                  <TableRow key={group.tenantId}>
                    <TableCell className="font-medium">
                      <EntityLinkButton
                        onClick={() => {
                          if (group.tenantId.startsWith('unit-label:') || group.tenantId.startsWith('__unit__')) {
                            const u = group.units[0];
                            if (u) openUnit({ ...u, propertyTitle: u.propertyTitle, property_id: u.property_id });
                            return;
                          }
                          void openTenantById(group.tenantId);
                        }}
                      >
                        {group.tenantName}
                      </EntityLinkButton>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {group.units.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            className="rounded-lg border border-border/80 bg-muted/30 px-2 py-1 text-xs hover:border-primary/50"
                            onClick={() =>
                              openUnit({ ...u, propertyTitle: u.propertyTitle, property_id: u.property_id })
                            }
                          >
                            יח׳ {u.unit_number}
                            {u.unit_name ? ` · ${u.unit_name}` : ''}
                          </button>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {group.units.reduce((s, u) => s + (u.area_sqm ?? 0), 0) || '—'}
                      {group.units.some((u) => u.area_sqm) ? ' מ"ר' : ''}
                    </TableCell>
                    <TableCell className="font-medium text-primary">
                      {formatCurrency(
                        sumDisplayRent(
                          group.units.map((u) => {
                            const lease = activeLeaseForUnit(activeLeases, u.id);
                            return {
                              amount: lease?.monthly_rent ?? u.monthly_rent ?? 0,
                              terms: lease
                                ? leaseDisplayTerms(lease, u.monthly_rent)
                                : unitRentTermsWithoutLease(),
                            };
                          }),
                          showIncludingVat,
                        ),
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (group.tenantId.startsWith('unit-label:') || group.tenantId.startsWith('__unit__')) {
                            const u = group.units[0];
                            if (u) openUnit({ ...u, propertyTitle: u.propertyTitle, property_id: u.property_id });
                            return;
                          }
                          void openTenantById(group.tenantId);
                        }}
                      >
                        עריכה / החלפת יחידות
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {listForMainView.length > 0 && view === 'cards' && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {listForMainView.map((unit) => (
              <ManagedUnitCard
                key={unit.id}
                unit={unit}
                rentLabel={unit.monthly_rent == null ? 'חסר' : formatUnitRent(unit, activeLeases)}
                occupancyLabel={occupancyLabelHe(deriveUnitOccupancy(unit, scopedLeases))}
                onOpen={() =>
                  openUnit({ ...unit, propertyTitle: unit.propertyTitle, property_id: unit.property_id })
                }
                onEdit={() => setEditingUnit(unit)}
                propertyMeta={properties.find((p) => p.id === unit.property_id)}
              />
            ))}
          </div>
        )}

        {listForMainView.length > 0 && (propertyFilter || view === 'table') && (
          <div className="space-y-3">
            {propertyFilter && (
              <h3 className="text-sm font-semibold text-foreground">
                {tenantGroups.length > 0 ? 'יחידות בודדות / פנויות' : 'כל היחידות'}
              </h3>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>מספר</TableHead>
                  <TableHead>שם</TableHead>
                  {!propertyFilter && <TableHead>נכס</TableHead>}
                  <TableHead>סטטוס</TableHead>
                  {!propertyFilter && <TableHead>שוכר</TableHead>}
                  <TableHead>חוזה</TableHead>
                  <TableHead>שטח</TableHead>
                  <TableHead>שכ&quot;ד</TableHead>
                  <TableHead className="min-w-[9rem]">שיווק</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {listForMainView.map((unit) => (
                  <TableRow
                    key={unit.id}
                    className={`cursor-pointer ${openId === unit.id ? 'bg-primary/5 ring-1 ring-primary/30' : ''}`}
                    onClick={() => openUnit({ ...unit, propertyTitle: unit.propertyTitle, property_id: unit.property_id })}
                  >
                    <TableCell className="font-medium">{unit.unit_number}</TableCell>
                    <TableCell>{unit.unit_status === 'occupied' ? (unit.unit_name ?? '—') : '—'}</TableCell>
                    {!propertyFilter && (
                      <TableCell>
                        <Link to={`/broker/properties/${unit.property_id}?tab=tenants`} className="text-primary hover:underline">
                          {unit.propertyTitle}
                        </Link>
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="space-y-1">
                        <Badge variant={STATUS_VARIANT[unit.unit_status] ?? 'outline'}>
                          {UNIT_STATUS_LABELS[unit.unit_status]}
                        </Badge>
                        <p className="text-meta text-xs">{occupancyLabelHe(deriveUnitOccupancy(unit, scopedLeases))}</p>
                      </div>
                    </TableCell>
                    {!propertyFilter && (
                      <TableCell>
                        {unitShowsTenant(unit) && unit.tenant_id ? (
                          <EntityLinkButton onClick={() => void openTenantById(unit.tenant_id!)}>
                            {unit.tenant_name}
                          </EntityLinkButton>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      {unitShowsTenant(unit) && unit.lease_id ? (
                        <EntityLinkButton onClick={() => void openLeaseById(unit.lease_id!)}>צפייה</EntityLinkButton>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>{unit.area_sqm ? `${unit.area_sqm} מ"ר` : '—'}</TableCell>
                    <TableCell className="font-medium text-primary">
                      {unit.monthly_rent == null ? 'חסר' : unit.monthly_rent === 0 ? '0' : formatUnitRent(unit, activeLeases)}
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <UnitMarketingButton
                        property={
                          scopedPropertyMeta ?? {
                            id: unit.property_id,
                            title: unit.propertyTitle,
                            city: '',
                            address: '',
                          }
                        }
                        unit={unit}
                        showStatus
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="עריכת יחידה"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingUnit(unit);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:hidden">
        {filtered.map((unit) => (
          <ManagedUnitCard
            key={unit.id}
            unit={unit}
            rentLabel={unit.monthly_rent == null ? 'חסר' : formatUnitRent(unit, activeLeases)}
            occupancyLabel={occupancyLabelHe(deriveUnitOccupancy(unit, scopedLeases))}
            onOpen={() =>
              openUnit({ ...unit, propertyTitle: unit.propertyTitle, property_id: unit.property_id })
            }
            onEdit={() => setEditingUnit(unit)}
            propertyMeta={properties.find((p) => p.id === unit.property_id)}
          />
        ))}
      </div>
      </>
    </BrokerWorkspaceShell>

      <UnitFormModal
        open={Boolean(editingUnit)}
        onClose={() => setEditingUnit(null)}
        onSubmit={handleUnitUpdate}
        title={editingUnit ? `עריכת יחידה ${editingUnit.unit_number}` : 'עריכת יחידה'}
        propertyId={editingUnit?.property_id}
        tenants={unitTenants.map((t) => ({
          id: t.id,
          full_name: t.full_name,
          company_name: t.company_name,
          phone: t.phone,
          unit_number: t.unit_number,
          id_number: t.id_number,
        }))}
        initial={
          editingUnit
            ? {
                unit_number: editingUnit.unit_number,
                unit_name: editingUnit.unit_name ?? '',
                area_sqm: editingUnit.area_sqm != null ? String(editingUnit.area_sqm) : '',
                monthly_rent: editingUnit.monthly_rent != null ? String(editingUnit.monthly_rent) : '',
                unit_status: editingUnit.unit_status,
                floor: editingUnit.floor != null ? String(editingUnit.floor) : '',
                tenant_id: editingUnit.tenant_id ?? '',
              }
            : undefined
        }
      />
    </>
  );
}
