import {
  loadDemoIsolatedAtomicState,
  type IsolatedBusinessState,
  type IsolatedLeaseRow,
} from './isolatedAtomicSave';
import type { Lease, PropertyWithUnits, Tenant } from '../../types/domain';

function isolatedLeaseMatchesProperty(lease: IsolatedLeaseRow, propertyId: string): boolean {
  return lease.property_id === propertyId || lease.catalogPropertyId === propertyId;
}

function tenantName(state: IsolatedBusinessState, tenantId: string | null | undefined, fallback?: string): string {
  if (!tenantId) return fallback ?? '—';
  return state.tenants.find((row) => row.id === tenantId)?.display_name ?? fallback ?? tenantId;
}

function mapIsolatedLease(
  lease: IsolatedLeaseRow,
  state: IsolatedBusinessState,
  property: PropertyWithUnits,
  existing?: Lease,
): Lease {
  const unit = property.units.find(
    (row) => row.id === lease.unit_id || row.id === lease.catalogUnitId,
  );
  return {
    ...(existing ?? {
      id: lease.id,
      property_id: property.id,
      tenant_id: lease.tenant_id,
      tenant_name: tenantName(state, lease.tenant_id),
      start_date: lease.start_date ?? '',
      end_date: lease.end_date ?? '',
      monthly_rent: lease.monthly_rent ?? 0,
      is_active: lease.status === 'active',
    }),
    id: existing && lease.catalogLeaseId === existing.id ? existing.id : lease.id,
    property_id: property.id,
    property_title: property.title,
    unit_id: unit?.id ?? lease.catalogUnitId ?? lease.unit_id,
    unit_number: unit?.unit_number ?? existing?.unit_number ?? undefined,
    tenant_id: lease.catalogTenantId ?? lease.tenant_id,
    tenant_name: tenantName(state, lease.tenant_id, existing?.tenant_name),
    start_date: lease.start_date ?? existing?.start_date ?? '',
    end_date: lease.agreed_end_date ?? lease.end_date ?? existing?.end_date ?? '',
    monthly_rent: lease.monthly_rent ?? existing?.monthly_rent ?? 0,
    deposit: lease.deposit ?? existing?.deposit,
    include_vat: lease.include_vat ?? existing?.include_vat,
    vat_rate:
      typeof lease.vat_rate === 'number'
        ? lease.vat_rate <= 1
          ? lease.vat_rate * 100
          : lease.vat_rate
        : existing?.vat_rate,
    is_active: lease.status === 'active',
    terminated_date: lease.status === 'cancelled' ? lease.start_date ?? null : existing?.terminated_date,
  };
}

/** Demo-only overlay so isolated import saves appear on property screens without writing production tables. */
export function overlayIsolatedPropertyWorkspace(input: {
  property: PropertyWithUnits;
  tenants: Tenant[];
  leases: Lease[];
  state: IsolatedBusinessState;
}): { property: PropertyWithUnits; tenants: Tenant[]; leases: Lease[] } {
  const { state } = input;
  if (state.leases.length === 0 && state.units.length === 0) {
    return { property: input.property, tenants: input.tenants, leases: input.leases };
  }

  const units = input.property.units.map((unit) => {
    const isolated = state.units.find((row) => row.id === unit.id || row.catalog_unit_id === unit.id);
    if (!isolated) return unit;
    const activeLease = state.leases.find(
      (row) =>
        (row.unit_id === isolated.id || row.catalogUnitId === unit.id || row.unit_ids?.includes(isolated.id)) &&
        row.status === 'active',
    );
    return {
      ...unit,
      tenant_id: isolated.tenant_id ?? unit.tenant_id,
      tenant_name: tenantName(state, isolated.tenant_id, unit.tenant_name),
      monthly_rent: isolated.monthly_rent ?? unit.monthly_rent,
      unit_status: isolated.unit_status === 'vacant' ? 'available' : isolated.unit_status === 'occupied' ? 'occupied' : unit.unit_status,
      lease_id: activeLease?.id ?? unit.lease_id,
    };
  });

  const leases = [...input.leases];
  for (const isolated of state.leases.filter((row) => isolatedLeaseMatchesProperty(row, input.property.id))) {
    const existingIndex = leases.findIndex(
      (row) => row.id === isolated.id || (isolated.catalogLeaseId != null && row.id === isolated.catalogLeaseId && isolated.id === isolated.catalogLeaseId),
    );
    if (existingIndex >= 0) {
      leases[existingIndex] = mapIsolatedLease(isolated, state, { ...input.property, units }, leases[existingIndex]);
      continue;
    }
    if (isolated.catalogLeaseId && isolated.id !== isolated.catalogLeaseId && isolated.status === 'ended') {
      const priorIndex = leases.findIndex((row) => row.id === isolated.catalogLeaseId);
      if (priorIndex >= 0) {
        leases[priorIndex] = mapIsolatedLease(isolated, state, { ...input.property, units }, leases[priorIndex]);
        continue;
      }
    }
    if (!leases.some((row) => row.id === isolated.id)) {
      leases.push(mapIsolatedLease(isolated, state, { ...input.property, units }));
    }
  }

  const tenants = [...input.tenants];
  for (const isolated of state.tenants) {
    const related = state.leases.some(
      (lease) =>
        isolatedLeaseMatchesProperty(lease, input.property.id) &&
        (lease.tenant_id === isolated.id || lease.catalogTenantId === isolated.id),
    );
    if (!related) continue;
    const existing = tenants.find((row) => row.id === isolated.id);
    if (existing) {
      existing.full_name = isolated.display_name || existing.full_name;
      continue;
    }
    tenants.push({
      id: isolated.id,
      full_name: isolated.display_name,
      company_name: isolated.display_name,
      company_number: isolated.company_number ?? undefined,
      id_number: isolated.id_number ?? undefined,
      phone: isolated.phone ?? undefined,
      email: isolated.email ?? undefined,
      status: 'active',
      property_id: input.property.id,
      property_title: input.property.title,
    });
  }

  const occupiedUnits = units.filter((unit) => unit.unit_status === 'occupied').length;
  const monthlyIncome = units.reduce((sum, unit) => sum + (unit.unit_status === 'occupied' ? unit.monthly_rent ?? 0 : 0), 0);

  return {
    property: {
      ...input.property,
      units,
      occupiedUnits,
      monthlyIncome,
    },
    tenants,
    leases,
  };
}

export function overlayIsolatedLeases(leases: Lease[], state = loadDemoIsolatedAtomicState()): Lease[] {
  if (state.leases.length === 0) return leases;
  const propertyIds = [...new Set(leases.map((row) => row.property_id))];
  let next = [...leases];
  for (const propertyId of propertyIds) {
    const propertyLeases = next.filter((row) => row.property_id === propertyId);
    const stub = {
      id: propertyId,
      title: propertyLeases[0]?.property_title ?? '',
      units: propertyLeases
        .filter((row) => row.unit_id)
        .map((row) => ({
          id: row.unit_id!,
          property_id: propertyId,
          unit_number: row.unit_number ?? '',
          unit_status: 'occupied' as const,
        })),
    } as PropertyWithUnits;
    next = overlayIsolatedPropertyWorkspace({
      property: stub,
      tenants: [],
      leases: next,
      state,
    }).leases;
  }
  return next;
}

export function overlayIsolatedTenants(
  tenants: Tenant[],
  leases: Lease[],
  state = loadDemoIsolatedAtomicState(),
): Tenant[] {
  if (state.tenants.length === 0 && state.leases.length === 0) return tenants;
  const overlaidLeases = overlayIsolatedLeases(leases, state);
  const next = tenants.map((tenant) => {
    const active = overlaidLeases.find((lease) => lease.tenant_id === tenant.id && lease.is_active);
    if (!active) {
      return { ...tenant, lease_id: undefined, unit_id: undefined, unit_number: undefined };
    }
    return {
      ...tenant,
      property_id: active.property_id,
      property_title: active.property_title ?? tenant.property_title,
      unit_id: active.unit_id,
      lease_id: active.id,
      unit_number: active.unit_number,
      monthly_rent: active.monthly_rent,
    };
  });
  for (const isolated of state.tenants) {
    if (next.some((row) => row.id === isolated.id)) continue;
    const active = overlaidLeases.find(
      (lease) => (lease.tenant_id === isolated.id || lease.tenant_id === isolated.id) && lease.is_active,
    );
    if (!active) continue;
    next.push({
      id: isolated.id,
      full_name: isolated.display_name,
      company_name: isolated.display_name,
      company_number: isolated.company_number ?? undefined,
      id_number: isolated.id_number ?? undefined,
      phone: isolated.phone ?? undefined,
      email: isolated.email ?? undefined,
      status: 'active',
      property_id: active.property_id,
      property_title: active.property_title,
      unit_id: active.unit_id,
      lease_id: active.id,
      unit_number: active.unit_number,
      monthly_rent: active.monthly_rent,
    });
  }
  return next;
}

export function overlayIsolatedProperty(property: PropertyWithUnits, state = loadDemoIsolatedAtomicState()): PropertyWithUnits {
  return overlayIsolatedPropertyWorkspace({
    property,
    tenants: [],
    leases: [],
    state,
  }).property;
}
