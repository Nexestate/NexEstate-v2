import { businessTodayYmd } from '../datetimeIl';
import { buildAtomicImportPlan, type ApprovedImportField, type LinkedRecordSnapshot } from './documentUnderstanding/atomicImportPlan';
import { applyLeaseContractTerms } from './leaseContractFields';
import { dayBefore } from './leaseReplacementPreview';

export type IsolatedTenantRow = {
  id: string;
  display_name: string;
  company_number?: string | null;
  id_number?: string | null;
  phone?: string | null;
  email?: string | null;
};

export type IsolatedUnitRow = {
  id: string;
  unit_number: string;
  area_sqm?: number | null;
  tenant_id?: string | null;
  monthly_rent?: number | null;
  unit_status?: 'vacant' | 'occupied';
  property_id?: string | null;
  catalog_unit_id?: string | null;
};

export type IsolatedLeaseStatus = 'active' | 'future' | 'ended' | 'cancelled';

export type IsolatedLeaseRow = {
  id: string;
  tenant_id: string;
  unit_id: string;
  unit_ids?: string[];
  start_date?: string | null;
  end_date?: string | null;
  agreed_end_date?: string | null;
  monthly_rent?: number | null;
  deposit?: number | null;
  include_vat?: boolean | null;
  vat_rate?: number | null;
  document_ref?: string | null;
  status?: IsolatedLeaseStatus;
  version: number;
  property_id?: string | null;
  catalog_lease_id?: string | null;
  catalogTenantId?: string | null;
  catalogUnitId?: string | null;
  catalogLeaseId?: string | null;
  catalogPropertyId?: string | null;
  approved_prior_lease_id?: string | null;
  approved_prior_lease_version?: number | null;
  approved_prior_end_date?: string | null;
  contractTerms?: import('./leaseContractFields').LeaseContractTerms;
};

export type IsolatedSaveHistory = {
  historyId?: string;
  at: number;
  idempotencyKey: string;
  operation: IsolatedSaveOperation;
  tenantId: string;
  unitId: string;
  leaseId: string;
  documentRef: string | null;
  previousTenantId?: string | null;
  previousLeaseId?: string | null;
  propertyId?: string | null;
  unitIds?: string[];
  effectiveDate?: string | null;
  actorUserId?: string | null;
  approvedByUserId?: string | null;
  reason?: string | null;
  notes?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  linkedDocuments?: string[];
  catalogTenantId?: string | null;
  catalogUnitId?: string | null;
  catalogLeaseId?: string | null;
  catalogPropertyId?: string | null;
};

export type IsolatedBusinessState = {
  tenants: IsolatedTenantRow[];
  units: IsolatedUnitRow[];
  leases: IsolatedLeaseRow[];
  history: IsolatedSaveHistory[];
  appliedKeys: string[];
};

export type IsolatedSaveOperation =
  | 'new_lease'
  | 'lease_extension'
  | 'import_annex'
  | 'update'
  | 'tenant_replacement'
  | 'future_lease'
  | 'replace_lease'
  | 'agreed_end'
  | 'future_activation'
  | 'future_cancellation'
  | 'correction';

export type IsolatedAtomicSaveInput = {
  approved: boolean;
  idempotencyKey: string;
  operation: IsolatedSaveOperation;
  fields: ApprovedImportField[];
  existing?: {
    tenantId?: string | null;
    unitId?: string | null;
    leaseId?: string | null;
  };
  documentRef?: string | null;
  additionalUnitIds?: string[];
  agreedEndDate?: string | null;
  agreedEndApproved?: boolean;
  today?: string;
  failAfter?: 'tenant' | 'unit' | 'lease' | null;
  propertyId?: string | null;
  catalogTenantId?: string | null;
  catalogUnitId?: string | null;
  catalogLeaseId?: string | null;
  actorUserId?: string | null;
  approvedByUserId?: string | null;
  reason?: string | null;
  notes?: string | null;
};

export type IsolatedAtomicSaveResult = {
  ok: boolean;
  replayed: boolean;
  rolledBack: boolean;
  conflict: string | null;
  state: IsolatedBusinessState;
  tenantId: string | null;
  unitId: string | null;
  leaseId: string | null;
};

function cloneState(state: IsolatedBusinessState): IsolatedBusinessState {
  return structuredClone(state);
}

function emptyToNull(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
}

function findTenant(state: IsolatedBusinessState, input: IsolatedAtomicSaveInput, writes: LinkedRecordSnapshot) {
  if (input.existing?.tenantId) {
    return (
      state.tenants.find((row) => row.id === input.existing?.tenantId) ??
      state.tenants.find((row) => row.id === input.catalogTenantId) ??
      null
    );
  }
  const company = String(writes.tenant?.company_number ?? '').trim();
  const idNumber = String(writes.tenant?.id_number ?? '').trim();
  const name = String(writes.tenant?.display_name ?? '').trim();
  return (
    state.tenants.find((row) => company && row.company_number === company) ??
    state.tenants.find((row) => idNumber && row.id_number === idNumber) ??
    state.tenants.find((row) => name && row.display_name === name) ??
    null
  );
}

function findUnit(state: IsolatedBusinessState, input: IsolatedAtomicSaveInput, writes: LinkedRecordSnapshot) {
  const catalogUnitId = input.existing?.unitId ?? input.catalogUnitId ?? null;
  if (catalogUnitId) {
    return (
      state.units.find((row) => row.id === catalogUnitId) ??
      state.units.find((row) => row.catalog_unit_id === catalogUnitId) ??
      null
    );
  }
  const unitNumber = String(writes.unit?.unit_number ?? '').trim();
  return unitNumber ? state.units.find((row) => row.unit_number === unitNumber) ?? null : null;
}

function findLease(state: IsolatedBusinessState, input: IsolatedAtomicSaveInput, tenantId: string, unitId: string) {
  if (input.existing?.leaseId) {
    return (
      state.leases.find((row) => row.id === input.existing?.leaseId) ??
      state.leases.find((row) => row.catalogLeaseId === input.existing?.leaseId) ??
      null
    );
  }
  return state.leases.find((row) => row.tenant_id === tenantId && row.unit_id === unitId) ?? null;
}

export type IsolatedCatalogSeed = {
  tenants?: IsolatedTenantRow[];
  units?: IsolatedUnitRow[];
  leases?: IsolatedLeaseRow[];
};

/** Copy selected catalog records into isolated state so a chosen unit can be saved even if the document omitted the unit number. */
export function hydrateIsolatedCatalogRecords(
  state: IsolatedBusinessState,
  seed: IsolatedCatalogSeed,
): IsolatedBusinessState {
  const next = cloneState(state);
  for (const tenant of seed.tenants ?? []) {
    if (!next.tenants.some((row) => row.id === tenant.id)) next.tenants.push(tenant);
  }
  for (const unit of seed.units ?? []) {
    const existing = next.units.find((row) => row.id === unit.id || row.catalog_unit_id === unit.id);
    if (!existing) {
      next.units.push({ ...unit, catalog_unit_id: unit.catalog_unit_id ?? unit.id });
    }
  }
  for (const lease of seed.leases ?? []) {
    if (!next.leases.some((row) => row.id === lease.id || row.catalogLeaseId === lease.id)) {
      next.leases.push({
        ...lease,
        catalogLeaseId: lease.catalogLeaseId ?? lease.id,
        version: lease.version || 1,
        status: lease.status ?? 'active',
      });
    }
  }
  return next;
}

function storedVatRatePercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (value === 0) return 0;
  return value <= 1 ? Math.round(value * 10000) / 100 : value;
}

function updatesExistingLease(operation: IsolatedSaveOperation): boolean {
  return operation === 'update' || operation === 'lease_extension' || operation === 'import_annex' || operation === 'agreed_end';
}

function mergeRecord<T extends Record<string, unknown>>(existing: T, writes: Record<string, unknown> | null): T {
  if (!writes) return existing;
  const next = { ...existing };
  for (const [key, value] of Object.entries(writes)) {
    const cleaned = emptyToNull(value);
    if (cleaned == null) continue;
    (next as Record<string, unknown>)[key] = cleaned;
  }
  return next;
}

export function createEmptyIsolatedBusinessState(): IsolatedBusinessState {
  return { tenants: [], units: [], leases: [], history: [], appliedKeys: [] };
}

const STORAGE_PREFIX = 'nexestate-ai-lease-isolated-atomic:';

export function loadIsolatedAtomicState(userId: string): IsolatedBusinessState {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId || 'anon'}`);
    if (!raw) return createEmptyIsolatedBusinessState();
    const parsed = JSON.parse(raw) as IsolatedBusinessState;
    return {
      tenants: parsed.tenants ?? [],
      units: parsed.units ?? [],
      leases: parsed.leases ?? [],
      history: parsed.history ?? [],
      appliedKeys: parsed.appliedKeys ?? [],
    };
  } catch {
    return createEmptyIsolatedBusinessState();
  }
}

export function saveIsolatedAtomicState(userId: string, state: IsolatedBusinessState): void {
  localStorage.setItem(`${STORAGE_PREFIX}${userId || 'anon'}`, JSON.stringify(state));
}

export function loadDemoIsolatedAtomicState(): IsolatedBusinessState {
  try {
    const preferred = localStorage.getItem(`${STORAGE_PREFIX}demo-user-1`);
    if (preferred) return loadIsolatedAtomicState('demo-user-1');
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(STORAGE_PREFIX)) continue;
      return loadIsolatedAtomicState(key.slice(STORAGE_PREFIX.length));
    }
  } catch {
    return createEmptyIsolatedBusinessState();
  }
  return createEmptyIsolatedBusinessState();
}

/** Isolated atomic save. Production tables are never touched. Missing fields never overwrite. Payment is never inferred. */
export function applyIsolatedAtomicSave(
  current: IsolatedBusinessState,
  input: IsolatedAtomicSaveInput,
): IsolatedAtomicSaveResult {
  const before = cloneState(current);
  if (!input.approved) {
    return {
      ok: false,
      replayed: false,
      rolledBack: false,
      conflict: 'approval_required',
      state: before,
      tenantId: null,
      unitId: null,
      leaseId: null,
    };
  }
  if (before.appliedKeys.includes(input.idempotencyKey)) {
    const previous = before.history.find((row) => row.idempotencyKey === input.idempotencyKey) ?? null;
    return {
      ok: true,
      replayed: true,
      rolledBack: false,
      conflict: null,
      state: before,
      tenantId: previous?.tenantId ?? null,
      unitId: previous?.unitId ?? null,
      leaseId: previous?.leaseId ?? null,
    };
  }

  const snapshot: LinkedRecordSnapshot = {
    tenant: input.existing?.tenantId
      ? ((before.tenants.find((row) => row.id === input.existing?.tenantId) as unknown as Record<string, unknown>) ?? null)
      : null,
    unit: input.existing?.unitId
      ? ((before.units.find((row) => row.id === input.existing?.unitId) as unknown as Record<string, unknown>) ?? null)
      : null,
    lease: input.existing?.leaseId
      ? ((before.leases.find((row) => row.id === input.existing?.leaseId) as unknown as Record<string, unknown>) ?? null)
      : null,
  };
  const plan = buildAtomicImportPlan(snapshot, input.fields);
  const next = cloneState(before);

  try {
    const matchedTenant = findTenant(next, input, plan.writes);
    const tenantWrites = plan.writes.tenant ?? {};
    let tenant: IsolatedTenantRow;
    if (matchedTenant) {
      tenant = mergeRecord(matchedTenant, {
        company_number: matchedTenant.company_number ? null : tenantWrites.company_number,
        id_number: matchedTenant.id_number ? null : tenantWrites.id_number,
        phone: matchedTenant.phone ? null : tenantWrites.phone,
        email: matchedTenant.email ? null : tenantWrites.email,
      }) as IsolatedTenantRow;
      next.tenants = next.tenants.map((row) => (row.id === tenant.id ? tenant : row));
    } else {
      if (updatesExistingLease(input.operation)) {
        return {
          ok: false,
          replayed: false,
          rolledBack: true,
          conflict: 'existing_tenant_required',
          state: before,
          tenantId: input.existing?.tenantId ?? input.catalogTenantId ?? null,
          unitId: input.existing?.unitId ?? input.catalogUnitId ?? null,
          leaseId: input.existing?.leaseId ?? input.catalogLeaseId ?? null,
        };
      }
      const displayName = String(tenantWrites.display_name ?? '').trim();
      if (!displayName) throw new Error('tenant_identity_missing');
      tenant = {
        id: `iso-tenant-${next.tenants.length + 1}`,
        display_name: displayName,
        company_number: (tenantWrites.company_number as string | null) ?? null,
        id_number: (tenantWrites.id_number as string | null) ?? null,
        phone: (tenantWrites.phone as string | null) ?? null,
        email: (tenantWrites.email as string | null) ?? null,
      };
      next.tenants.push(tenant);
    }
    if (input.failAfter === 'tenant') throw new Error('simulated_failure_after_tenant');

    const matchedUnit = findUnit(next, input, plan.writes);
    const unitWrites = plan.writes.unit ?? {};
    let unit: IsolatedUnitRow;
    if (matchedUnit) {
      unit = mergeRecord(matchedUnit, unitWrites) as IsolatedUnitRow;
      unit.property_id = unit.property_id ?? input.propertyId ?? null;
      unit.catalog_unit_id = unit.catalog_unit_id ?? input.catalogUnitId ?? null;
    } else {
      const unitNumber = String(unitWrites.unit_number ?? '').trim();
      const catalogUnitId = input.existing?.unitId ?? input.catalogUnitId ?? null;
      if (!unitNumber && !catalogUnitId) throw new Error('unit_identity_missing');
      unit = {
        id: catalogUnitId ?? `iso-unit-${next.units.length + 1}`,
        unit_number: unitNumber || catalogUnitId || 'יחידה',
        area_sqm: typeof unitWrites.area_sqm === 'number' ? unitWrites.area_sqm : null,
        tenant_id: null,
        monthly_rent: null,
        unit_status: 'vacant',
        property_id: input.propertyId ?? null,
        catalog_unit_id: input.catalogUnitId ?? null,
      };
      next.units.push(unit);
    }
    if (input.failAfter === 'unit') throw new Error('simulated_failure_after_unit');

    const today = input.today ?? businessTodayYmd();
    const startDate = String((plan.writes.lease ?? {}).start_date ?? '').slice(0, 10) || null;
    const futureStart = Boolean(startDate && startDate > today);
    const replacement =
      input.operation === 'tenant_replacement' ||
      input.operation === 'future_lease' ||
      input.operation === 'replace_lease';
    const occupyingLease = next.leases.find(
      (row) =>
        (row.unit_id === unit.id || row.unit_ids?.includes(unit.id)) &&
        row.status !== 'ended' &&
        row.status !== 'cancelled' &&
        row.status !== 'future',
    );
    if (occupyingLease && occupyingLease.tenant_id !== tenant.id && !replacement && input.operation === 'new_lease') {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'occupied_unit_requires_replacement',
        state: before,
        tenantId: occupyingLease.tenant_id,
        unitId: unit.id,
        leaseId: occupyingLease.id,
      };
    }
    if (input.propertyId && unit.property_id && unit.property_id !== input.propertyId) {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'unit_property_mismatch',
        state: before,
        tenantId: unit.tenant_id ?? null,
        unitId: unit.id,
        leaseId: occupyingLease?.id ?? null,
      };
    }
    const competingFuture = next.leases.find(
      (row) =>
        row.status === 'future' &&
        (row.unit_id === unit.id || row.unit_ids?.includes(unit.id)) &&
        row.id !== input.existing?.leaseId,
    );
    if ((input.operation === 'future_lease' || futureStart) && competingFuture) {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'competing_future_lease',
        state: before,
        tenantId: competingFuture.tenant_id,
        unitId: unit.id,
        leaseId: competingFuture.id,
      };
    }
    if (input.operation === 'future_lease' && !futureStart) {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'future_start_required',
        state: before,
        tenantId: occupyingLease?.tenant_id ?? tenant.id,
        unitId: unit.id,
        leaseId: occupyingLease?.id ?? null,
      };
    }
    if (replacement && occupyingLease && !input.agreedEndApproved) {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'agreed_end_approval_required',
        state: before,
        tenantId: occupyingLease.tenant_id,
        unitId: unit.id,
        leaseId: occupyingLease.id,
      };
    }

    if (input.operation === 'agreed_end') {
      if (!input.agreedEndApproved || !input.agreedEndDate) {
        return {
          ok: false,
          replayed: false,
          rolledBack: true,
          conflict: 'agreed_end_approval_required',
          state: before,
          tenantId: occupyingLease?.tenant_id ?? tenant.id,
          unitId: unit.id,
          leaseId: occupyingLease?.id ?? input.existing?.leaseId ?? null,
        };
      }
      const ending = occupyingLease ?? findLease(next, input, tenant.id, unit.id);
      if (!ending) {
        return {
          ok: false,
          replayed: false,
          rolledBack: true,
          conflict: 'lease_missing',
          state: before,
          tenantId: tenant.id,
          unitId: unit.id,
          leaseId: null,
        };
      }
      next.leases = next.leases.map((row) =>
        row.id === ending.id
          ? { ...row, status: 'ended', agreed_end_date: input.agreedEndDate, end_date: input.agreedEndDate, version: row.version + 1 }
          : row,
      );
      const stillOccupied = next.leases.some(
        (row) =>
          row.id !== ending.id &&
          (row.unit_id === unit.id || row.unit_ids?.includes(unit.id)) &&
          row.status === 'active',
      );
      if (!stillOccupied) {
        next.units = next.units.map((row) =>
          row.id === unit.id ? { ...row, tenant_id: null, unit_status: 'vacant' } : row,
        );
      }
      next.history.push({
        at: Date.now(),
        idempotencyKey: input.idempotencyKey,
        operation: 'agreed_end',
        tenantId: ending.tenant_id,
        unitId: unit.id,
        leaseId: ending.id,
        documentRef: input.documentRef ?? null,
        propertyId: input.propertyId ?? unit.property_id ?? null,
        effectiveDate: input.agreedEndDate,
        actorUserId: input.actorUserId ?? null,
        approvedByUserId: input.approvedByUserId ?? input.actorUserId ?? null,
        reason: input.reason ?? 'agreed_end',
        notes: input.notes ?? null,
        before: { leaseId: ending.id, tenantId: ending.tenant_id, unitTenantId: unit.tenant_id ?? null },
        after: { leaseId: ending.id, tenantId: ending.tenant_id, unitTenantId: stillOccupied ? unit.tenant_id ?? null : null },
        linkedDocuments: input.documentRef ? [input.documentRef] : [],
      });
      next.appliedKeys.push(input.idempotencyKey);
      return {
        ok: true,
        replayed: false,
        rolledBack: false,
        conflict: null,
        state: next,
        tenantId: ending.tenant_id,
        unitId: unit.id,
        leaseId: ending.id,
      };
    }

    const matchedLease = replacement ? null : findLease(next, input, tenant.id, unit.id);
    if (matchedLease && input.operation === 'new_lease' && !input.existing?.leaseId) {
      return {
        ok: false,
        replayed: false,
        rolledBack: true,
        conflict: 'duplicate_lease',
        state: before,
        tenantId: matchedLease.tenant_id,
        unitId: matchedLease.unit_id,
        leaseId: matchedLease.id,
      };
    }

    const resolvedAgreedEnd =
      input.agreedEndDate ?? (startDate ? dayBefore(startDate) : null) ?? occupyingLease?.end_date ?? null;

    if (replacement && occupyingLease) {
      const agreed = resolvedAgreedEnd;
      next.leases = next.leases.map((row) =>
        row.id === occupyingLease.id
          ? {
              ...row,
              agreed_end_date: agreed,
              end_date: agreed ?? row.end_date,
              status: futureStart ? row.status ?? 'active' : 'ended',
              version: row.version + 1,
            }
          : row,
      );
    }

    const leaseWrites = plan.writes.lease ?? {};
    const extraUnits = [...new Set([unit.id, ...(input.additionalUnitIds ?? [])])];
    let lease: IsolatedLeaseRow;
    if (matchedLease) {
      lease = mergeRecord(matchedLease, leaseWrites) as IsolatedLeaseRow;
      lease.vat_rate = storedVatRatePercent(lease.vat_rate);
      lease.version = matchedLease.version + 1;
      lease.document_ref = input.documentRef ?? matchedLease.document_ref ?? null;
      lease.unit_ids = extraUnits;
      lease.status = futureStart ? 'future' : 'active';
      lease = applyLeaseContractTerms(lease, leaseWrites);
      next.leases = next.leases.map((row) => (row.id === lease.id ? lease : row));
    } else {
      lease = applyLeaseContractTerms(
        {
          id: `iso-lease-${next.leases.length + 1}`,
          tenant_id: tenant.id,
          unit_id: unit.id,
          unit_ids: extraUnits,
          start_date: (leaseWrites.start_date as string | null) ?? null,
          end_date: (leaseWrites.end_date as string | null) ?? null,
          monthly_rent: typeof leaseWrites.monthly_rent === 'number' ? leaseWrites.monthly_rent : null,
          deposit: typeof leaseWrites.deposit === 'number' ? leaseWrites.deposit : null,
          include_vat: typeof leaseWrites.include_vat === 'boolean' ? leaseWrites.include_vat : null,
          vat_rate: storedVatRatePercent(leaseWrites.vat_rate),
          document_ref: input.documentRef ?? null,
          status: futureStart || input.operation === 'future_lease' ? 'future' : 'active',
          version: 1,
          property_id: input.propertyId ?? unit.property_id ?? null,
          catalogTenantId: input.catalogTenantId ?? null,
          catalogUnitId: input.catalogUnitId ?? null,
          catalogLeaseId: input.catalogLeaseId ?? null,
          catalogPropertyId: input.propertyId ?? null,
          approved_prior_lease_id: occupyingLease?.id ?? null,
          approved_prior_lease_version: occupyingLease ? occupyingLease.version + 1 : null,
          approved_prior_end_date: resolvedAgreedEnd,
        },
        leaseWrites,
      );
      next.leases.push(lease);
    }
    if (input.failAfter === 'lease') throw new Error('simulated_failure_after_lease');

    const activateNow = lease.status !== 'future';
    const keepTenantAssignment = updatesExistingLease(input.operation);
    next.units = next.units.map((row) => {
      if (!extraUnits.includes(row.id) && row.id !== unit.id) return row;
      if (!activateNow) return row.id === unit.id ? { ...unit, ...row } : row;
      if (keepTenantAssignment) {
        return {
          ...(row.id === unit.id ? unit : row),
          monthly_rent: typeof lease.monthly_rent === 'number' ? lease.monthly_rent : row.monthly_rent,
        };
      }
      return {
        ...(row.id === unit.id ? unit : row),
        tenant_id: tenant.id,
        unit_status: 'occupied',
        monthly_rent: typeof lease.monthly_rent === 'number' ? lease.monthly_rent : row.monthly_rent,
      };
    });

    next.history.push({
      at: Date.now(),
      idempotencyKey: input.idempotencyKey,
      operation: input.operation,
      tenantId: tenant.id,
      unitId: unit.id,
      leaseId: lease.id,
      documentRef: input.documentRef ?? null,
      previousTenantId: occupyingLease?.tenant_id ?? null,
      previousLeaseId: occupyingLease?.id ?? null,
      propertyId: input.propertyId ?? unit.property_id ?? null,
      unitIds: extraUnits,
      effectiveDate: startDate,
      actorUserId: input.actorUserId ?? null,
      approvedByUserId: input.approvedByUserId ?? input.actorUserId ?? null,
      reason: input.reason ?? input.operation,
      notes: input.notes ?? null,
      before: {
        tenantId: occupyingLease?.tenant_id ?? matchedTenant?.id ?? null,
        leaseId: occupyingLease?.id ?? matchedLease?.id ?? null,
        unitTenantId: matchedUnit?.tenant_id ?? null,
        monthlyRent: occupyingLease?.monthly_rent ?? matchedLease?.monthly_rent ?? null,
      },
      after: {
        tenantId: tenant.id,
        leaseId: lease.id,
        unitTenantId: activateNow ? tenant.id : matchedUnit?.tenant_id ?? null,
        monthlyRent: lease.monthly_rent ?? null,
      },
      linkedDocuments: input.documentRef ? [input.documentRef] : [],
      catalogTenantId: input.catalogTenantId ?? null,
      catalogUnitId: input.catalogUnitId ?? null,
      catalogLeaseId: input.catalogLeaseId ?? null,
      catalogPropertyId: input.propertyId ?? null,
    });
    next.appliedKeys.push(input.idempotencyKey);

    return {
      ok: true,
      replayed: false,
      rolledBack: false,
      conflict: null,
      state: next,
      tenantId: tenant.id,
      unitId: unit.id,
      leaseId: lease.id,
    };
  } catch (error) {
    return {
      ok: false,
      replayed: false,
      rolledBack: true,
      conflict: error instanceof Error ? error.message : 'save_failed',
      state: before,
      tenantId: null,
      unitId: null,
      leaseId: null,
    };
  }
}
