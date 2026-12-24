import type { IsolatedSaveHistory, IsolatedSaveOperation } from '../aiLease/isolatedAtomicSave';
import { businessTodayYmd } from '../datetimeIl';
import { isDemoMode, isMissingRelation, requireSupabase } from './serviceHelpers';
import type { RentalHistoryScope } from '../aiLease/rentalHistory';
import type { HistoryCatalogNames } from '../aiLease/rentalHistoryDisplay';

export type RentalHistorySource = 'database' | 'isolated' | 'unavailable';

export type RentalTimelineLease = {
  id: string;
  tenantId: string | null;
  tenantName: string;
  unitId: string | null;
  unitNumber: string;
  startDate: string | null;
  endDate: string | null;
  monthlyRent: number | null;
  isActive: boolean;
  terminatedDate: string | null;
  timeline: 'previous' | 'current' | 'future';
};

type HistoryRow = {
  id: string;
  manager_id: string;
  property_id: string | null;
  unit_id: string | null;
  lease_id: string | null;
  tenant_id: string | null;
  previous_lease_id: string | null;
  previous_tenant_id: string | null;
  operation: string;
  idempotency_key: string;
  document_ref: string | null;
  linked_documents: string[] | null;
  effective_date: string | null;
  executed_at: string;
  actor_user_id: string | null;
  approved_by_user_id: string | null;
  reason: string | null;
  notes: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
};

function asOperation(value: string): IsolatedSaveOperation {
  if (
    value === 'new_lease' ||
    value === 'lease_extension' ||
    value === 'import_annex' ||
    value === 'update' ||
    value === 'tenant_replacement' ||
    value === 'future_lease' ||
    value === 'replace_lease' ||
    value === 'agreed_end' ||
    value === 'future_activation' ||
    value === 'future_cancellation' ||
    value === 'correction'
  ) {
    return value;
  }
  return 'update';
}

export function mapHistoryRow(row: HistoryRow): IsolatedSaveHistory {
  return {
    historyId: row.id,
    at: new Date(row.executed_at).getTime(),
    idempotencyKey: row.idempotency_key,
    operation: asOperation(row.operation),
    tenantId: row.tenant_id ?? '',
    unitId: row.unit_id ?? '',
    leaseId: row.lease_id ?? '',
    documentRef: row.document_ref,
    previousTenantId: row.previous_tenant_id,
    previousLeaseId: row.previous_lease_id,
    propertyId: row.property_id,
    effectiveDate: row.effective_date,
    actorUserId: row.actor_user_id,
    approvedByUserId: row.approved_by_user_id,
    reason: row.reason,
    notes: row.notes,
    before: row.before_state,
    after: row.after_state,
    linkedDocuments: Array.isArray(row.linked_documents) ? row.linked_documents : [],
    catalogTenantId: row.tenant_id,
    catalogUnitId: row.unit_id,
    catalogLeaseId: row.lease_id,
    catalogPropertyId: row.property_id,
  };
}

export async function fetchRentalHistory(
  managerId: string,
  scope: RentalHistoryScope,
): Promise<{ source: RentalHistorySource; rows: IsolatedSaveHistory[] }> {
  if (isDemoMode() || !managerId) return { source: 'isolated', rows: [] };
  const client = requireSupabase();
  let query = client
    .from('lease_rental_history')
    .select(
      'id, manager_id, property_id, unit_id, lease_id, tenant_id, previous_lease_id, previous_tenant_id, operation, idempotency_key, document_ref, linked_documents, effective_date, executed_at, actor_user_id, approved_by_user_id, reason, notes, before_state, after_state',
    )
    .eq('manager_id', managerId)
    .order('executed_at', { ascending: true });

  if (scope.unitId) query = query.eq('unit_id', scope.unitId);
  else if (scope.leaseId) query = query.or(`lease_id.eq.${scope.leaseId},previous_lease_id.eq.${scope.leaseId}`);
  else if (scope.tenantId) query = query.or(`tenant_id.eq.${scope.tenantId},previous_tenant_id.eq.${scope.tenantId}`);
  else if (scope.propertyId) query = query.eq('property_id', scope.propertyId);

  const { data, error } = await query;
  if (error) {
    if (isMissingRelation(error)) return { source: 'unavailable', rows: [] };
    throw error;
  }
  return { source: 'database', rows: ((data ?? []) as HistoryRow[]).map(mapHistoryRow) };
}

function timelineOf(row: {
  is_active: boolean | null;
  start_date: string | null;
  end_date: string | null;
  terminated_date: string | null;
}, today: string): RentalTimelineLease['timeline'] {
  const start = row.start_date ?? '';
  const end = row.terminated_date ?? row.end_date ?? '';
  if (!row.is_active && start && start > today) return 'future';
  if (!row.is_active || (end && end < today)) return 'previous';
  return 'current';
}

export async function fetchRentalTimeline(
  managerId: string,
  scope: RentalHistoryScope,
): Promise<{ leases: RentalTimelineLease[]; catalog: HistoryCatalogNames }> {
  if (isDemoMode() || !managerId) return { leases: [], catalog: {} };
  const client = requireSupabase();
  let query = client
    .from('leases')
    .select(
      'id, tenant_id, unit_id, property_id, start_date, end_date, monthly_rent, is_active, terminated_date, tenants(full_name), property_units(unit_number)',
    )
    .eq('manager_id', managerId)
    .order('start_date', { ascending: true });

  if (scope.unitId) query = query.eq('unit_id', scope.unitId);
  else if (scope.leaseId) query = query.eq('id', scope.leaseId);
  else if (scope.tenantId) query = query.eq('tenant_id', scope.tenantId);
  else if (scope.propertyId) query = query.eq('property_id', scope.propertyId);
  else return { leases: [], catalog: {} };

  const { data, error } = await query;
  if (error) {
    if (isMissingRelation(error)) return { leases: [], catalog: {} };
    throw error;
  }

  const today = businessTodayYmd();
  const catalog: HistoryCatalogNames = { tenants: {}, units: {} };
  const leases = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const tenant = row.tenants as { full_name?: string } | null;
    const unit = row.property_units as { unit_number?: string } | null;
    const tenantId = (row.tenant_id as string | null) ?? null;
    const unitId = (row.unit_id as string | null) ?? null;
    const tenantName = tenant?.full_name?.trim() || tenantId || '—';
    const unitNumber = unit?.unit_number?.trim() || unitId || '—';
    if (tenantId) catalog.tenants![tenantId] = tenantName;
    if (unitId) catalog.units![unitId] = unitNumber;
    return {
      id: String(row.id),
      tenantId,
      tenantName,
      unitId,
      unitNumber,
      startDate: (row.start_date as string | null) ?? null,
      endDate: (row.end_date as string | null) ?? null,
      monthlyRent: row.monthly_rent == null ? null : Number(row.monthly_rent),
      isActive: Boolean(row.is_active),
      terminatedDate: (row.terminated_date as string | null) ?? null,
      timeline: timelineOf(
        {
          is_active: (row.is_active as boolean | null) ?? false,
          start_date: (row.start_date as string | null) ?? null,
          end_date: (row.end_date as string | null) ?? null,
          terminated_date: (row.terminated_date as string | null) ?? null,
        },
        today,
      ),
    };
  });

  if (scope.leaseId && leases[0]?.unitId) {
    const unitTimeline = await fetchRentalTimeline(managerId, { unitId: leases[0].unitId, propertyId: scope.propertyId });
    return unitTimeline;
  }

  return { leases, catalog };
}
