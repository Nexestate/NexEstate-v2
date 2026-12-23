import { businessTodayYmd } from '../datetimeIl';
import type { IsolatedBusinessState, IsolatedLeaseRow, IsolatedSaveHistory } from './isolatedAtomicSave';

export type RentalHistoryScope = {
  unitId?: string | null;
  tenantId?: string | null;
  leaseId?: string | null;
  propertyId?: string | null;
};

export function historyMatchesScope(row: IsolatedSaveHistory, scope: RentalHistoryScope): boolean {
  if (scope.leaseId) {
    return row.leaseId === scope.leaseId || row.catalogLeaseId === scope.leaseId || row.previousLeaseId === scope.leaseId;
  }
  if (scope.unitId) {
    return row.unitId === scope.unitId || row.catalogUnitId === scope.unitId || Boolean(row.unitIds?.includes(scope.unitId));
  }
  if (scope.tenantId) {
    return (
      row.tenantId === scope.tenantId ||
      row.catalogTenantId === scope.tenantId ||
      row.previousTenantId === scope.tenantId
    );
  }
  if (scope.propertyId) {
    return row.propertyId === scope.propertyId || row.catalogPropertyId === scope.propertyId;
  }
  return false;
}

export function listRentalHistory(state: IsolatedBusinessState, scope: RentalHistoryScope): IsolatedSaveHistory[] {
  return [...state.history]
    .filter((row) => historyMatchesScope(row, scope))
    .sort((a, b) => a.at - b.at);
}

export function chronologicalLeases(
  state: IsolatedBusinessState,
  scope: RentalHistoryScope,
  today = businessTodayYmd(),
): Array<IsolatedLeaseRow & { timeline: 'previous' | 'current' | 'future' }> {
  return state.leases
    .filter((lease) => {
      if (scope.leaseId && lease.id !== scope.leaseId && lease.catalogLeaseId !== scope.leaseId) return false;
      if (scope.unitId && lease.unit_id !== scope.unitId && lease.catalogUnitId !== scope.unitId && !lease.unit_ids?.includes(scope.unitId)) {
        return false;
      }
      if (scope.tenantId && lease.tenant_id !== scope.tenantId && lease.catalogTenantId !== scope.tenantId) return false;
      if (scope.propertyId && lease.property_id !== scope.propertyId && lease.catalogPropertyId !== scope.propertyId) return false;
      return Boolean(scope.leaseId || scope.unitId || scope.tenantId || scope.propertyId);
    })
    .map((lease) => {
      const start = lease.start_date ?? '';
      const end = lease.agreed_end_date ?? lease.end_date ?? '';
      let timeline: 'previous' | 'current' | 'future' = 'current';
      if (lease.status === 'future' || (start && start > today)) timeline = 'future';
      else if (lease.status === 'ended' || lease.status === 'cancelled' || (end && end < today)) timeline = 'previous';
      return { ...lease, timeline };
    })
    .sort((a, b) => String(a.start_date ?? '').localeCompare(String(b.start_date ?? '')));
}

export function historyTitleHe(row: Pick<IsolatedSaveHistory, 'operation' | 'idempotencyKey'> & { operation: string }): string {
  switch (row.operation) {
    case 'tenant_replacement':
      return 'החלפת שוכר';
    case 'future_lease':
      return row.idempotencyKey.startsWith('activate:')
        ? 'הפעלת חוזה עתידי'
        : row.idempotencyKey.startsWith('cancel-future:')
          ? 'ביטול חוזה עתידי'
          : 'תזמון חוזה עתידי';
    case 'future_activation':
      return 'הפעלת חוזה עתידי';
    case 'future_cancellation':
      return 'ביטול חוזה עתידי';
    case 'replace_lease':
      return 'החלפת חוזה';
    case 'lease_extension':
      return 'הארכת חוזה';
    case 'import_annex':
      return 'נספח לחוזה';
    case 'agreed_end':
      return 'סיום מוסכם';
    case 'correction':
      return 'תיקון פעולה עסקית';
    case 'update':
      return 'עדכון חוזה';
    default:
      return 'יצירת חוזה';
  }
}
