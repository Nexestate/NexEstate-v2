import type { IsolatedAtomicSaveResult, IsolatedBusinessState, IsolatedLeaseRow, IsolatedSaveHistory } from './isolatedAtomicSave';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCatalogUuid(id: string | null | undefined): id is string {
  return Boolean(id && UUID_RE.test(id));
}

export type LeaseImportPersistOp =
  | {
      kind: 'insert_tenant';
      localId: string;
      full_name: string;
      company_number: string | null;
      id_number: string | null;
      phone: string | null;
      email: string | null;
    }
  | {
      kind: 'update_tenant_missing_only';
      tenantId: string;
      patch: Record<string, string>;
    }
  | {
      kind: 'insert_lease';
      localId: string;
      tenantLocalId: string;
      unitId: string;
      propertyId: string;
      start_date: string;
      end_date: string | null;
      monthly_rent: number;
      deposit: number | null;
      include_vat: boolean | null;
      vat_rate: number | null;
      is_active: boolean;
    }
  | {
      kind: 'update_lease_missing_only';
      leaseId: string;
      patch: Record<string, string | number | boolean | null>;
    }
  | {
      kind: 'end_lease';
      leaseId: string;
      agreedEndDate: string | null;
    }
  | {
      kind: 'occupy_unit';
      unitId: string;
      tenantLocalId: string;
      monthly_rent: number | null;
    }
  | {
      kind: 'insert_history';
      history: IsolatedSaveHistory;
    };

export type LeaseImportPersistPlan = {
  ok: boolean;
  blockedReasonHe: string | null;
  ops: LeaseImportPersistOp[];
  snapshotIds: { leaseIds: string[]; tenantIds: string[]; unitIds: string[] };
};

function missingOnlyPatch(
  existing: Record<string, unknown> | null,
  proposed: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean | null> {
  const patch: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(proposed)) {
    if (value === undefined || value === null || value === '') continue;
    const current = existing?.[key];
    if (current === undefined || current === null || current === '') patch[key] = value;
  }
  return patch;
}

export function buildLeaseImportPersistPlan(input: {
  persistEnabled: boolean;
  historyTableReady: boolean;
  before: IsolatedBusinessState;
  result: IsolatedAtomicSaveResult;
}): LeaseImportPersistPlan {
  const empty: LeaseImportPersistPlan = {
    ok: false,
    blockedReasonHe: null,
    ops: [],
    snapshotIds: { leaseIds: [], tenantIds: [], unitIds: [] },
  };

  if (!input.persistEnabled) {
    return { ...empty, blockedReasonHe: 'כתיבה עסקית לשרת כבויה. השמירה נשארת בסביבה המבודדת.' };
  }
  if (!input.result.ok || !input.result.leaseId || !input.result.tenantId || !input.result.unitId) {
    return { ...empty, blockedReasonHe: 'אין תוצאת שמירה מבודדת תקינה להעברה לשרת.' };
  }
  if (!input.historyTableReady) {
    return {
      ...empty,
      blockedReasonHe: 'טבלת היסטוריית השכירות עדיין לא הוחלה. אין שמירה חלקית בלי תיעוד קבוע.',
    };
  }

  const after = input.result.state;
  const history = after.history[after.history.length - 1];
  if (!history) {
    return { ...empty, blockedReasonHe: 'חסר אירוע היסטוריה לשמירה.' };
  }

  const tenant = after.tenants.find((row) => row.id === input.result.tenantId);
  const unit = after.units.find((row) => row.id === input.result.unitId);
  const lease = after.leases.find((row) => row.id === input.result.leaseId);
  if (!tenant || !unit || !lease) {
    return { ...empty, blockedReasonHe: 'חסרים שוכר, יחידה או חוזה בתוצאת השמירה.' };
  }

  const unitId = unit.catalog_unit_id ?? unit.id;
  const propertyId = lease.property_id ?? unit.property_id ?? history.propertyId ?? null;
  if (!isCatalogUuid(unitId) || !isCatalogUuid(propertyId)) {
    return { ...empty, blockedReasonHe: 'חסר מזהה נכס או יחידה מהמערכת. אין יצירת יחידה חדשה בייבוא זה.' };
  }
  if (!lease.start_date || lease.monthly_rent == null) {
    return { ...empty, blockedReasonHe: 'חסרים תאריך התחלה או דמי שכירות. אין הסקת תשלום ואין שמירה חלקית.' };
  }

  const ops: LeaseImportPersistOp[] = [];
  const snapshotIds = {
    leaseIds: [history.previousLeaseId, history.catalogLeaseId, lease.catalogLeaseId].filter(isCatalogUuid) as string[],
    tenantIds: [history.previousTenantId, history.catalogTenantId, tenant.id].filter(isCatalogUuid) as string[],
    unitIds: [unitId],
  };

  const catalogTenantId = isCatalogUuid(tenant.id) ? tenant.id : history.catalogTenantId;
  if (catalogTenantId && isCatalogUuid(catalogTenantId)) {
    const beforeTenant = input.before.tenants.find((row) => row.id === catalogTenantId) ?? null;
    const patch = missingOnlyPatch(beforeTenant as unknown as Record<string, unknown> | null, {
      company_number: tenant.company_number,
      id_number: tenant.id_number,
      phone: tenant.phone,
      email: tenant.email,
    }) as Record<string, string>;
    if (Object.keys(patch).length > 0) {
      ops.push({ kind: 'update_tenant_missing_only', tenantId: catalogTenantId, patch });
    }
  } else {
    ops.push({
      kind: 'insert_tenant',
      localId: tenant.id,
      full_name: tenant.display_name,
      company_number: tenant.company_number ?? null,
      id_number: tenant.id_number ?? null,
      phone: tenant.phone ?? null,
      email: tenant.email ?? null,
    });
  }

  const previousLeaseId = history.previousLeaseId;
  if (previousLeaseId && isCatalogUuid(previousLeaseId) && history.operation !== 'update') {
    const previousAfter = after.leases.find((row) => row.id === previousLeaseId);
    if (previousAfter?.status === 'ended') {
      ops.push({
        kind: 'end_lease',
        leaseId: previousLeaseId,
        agreedEndDate: previousAfter.agreed_end_date ?? previousAfter.end_date ?? null,
      });
    }
  }

  const existingLeaseId = lease.catalogLeaseId ?? (isCatalogUuid(lease.id) ? lease.id : null);
  if (existingLeaseId && history.operation === 'update') {
    const beforeLease = input.before.leases.find((row) => row.id === existingLeaseId) as IsolatedLeaseRow | undefined;
    const patch = missingOnlyPatch(beforeLease as unknown as Record<string, unknown> | null, {
      start_date: lease.start_date,
      end_date: lease.end_date,
      monthly_rent: lease.monthly_rent,
      deposit: lease.deposit,
      include_vat: lease.include_vat,
      vat_rate: lease.vat_rate,
    });
    ops.push({ kind: 'update_lease_missing_only', leaseId: existingLeaseId, patch });
  } else {
    ops.push({
      kind: 'insert_lease',
      localId: lease.id,
      tenantLocalId: catalogTenantId && isCatalogUuid(catalogTenantId) ? catalogTenantId : tenant.id,
      unitId,
      propertyId,
      start_date: lease.start_date,
      end_date: lease.end_date ?? null,
      monthly_rent: lease.monthly_rent,
      deposit: lease.deposit ?? null,
      include_vat: lease.include_vat ?? null,
      vat_rate: lease.vat_rate ?? null,
      is_active: lease.status !== 'future',
    });
  }

  if (lease.status !== 'future') {
    ops.push({
      kind: 'occupy_unit',
      unitId,
      tenantLocalId: catalogTenantId && isCatalogUuid(catalogTenantId) ? catalogTenantId : tenant.id,
      monthly_rent: lease.monthly_rent ?? null,
    });
  }

  ops.push({ kind: 'insert_history', history });

  return { ok: true, blockedReasonHe: null, ops, snapshotIds };
}
