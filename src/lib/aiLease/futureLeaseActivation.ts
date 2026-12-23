import { businessTodayYmd } from '../datetimeIl';
import type { IsolatedBusinessState, IsolatedLeaseRow, IsolatedUnitRow } from './isolatedAtomicSave';

export type FutureActivationResult = {
  state: IsolatedBusinessState;
  activatedLeaseIds: string[];
  skippedLeaseIds: string[];
};

function cloneState(state: IsolatedBusinessState): IsolatedBusinessState {
  return structuredClone(state);
}

function due(lease: IsolatedLeaseRow, today: string): boolean {
  return lease.status === 'future' && Boolean(lease.start_date && lease.start_date <= today);
}

/**
 * Isolated, idempotent activation of future leases.
 * Production tables are never touched. Prior tenants and documents stay.
 */
export function activateDueFutureLeases(
  current: IsolatedBusinessState,
  options?: { today?: string; approvedLeaseIds?: string[] },
): FutureActivationResult {
  const today = options?.today ?? businessTodayYmd();
  const approved = new Set(options?.approvedLeaseIds ?? []);
  const next = cloneState(current);
  const activatedLeaseIds: string[] = [];
  const skippedLeaseIds: string[] = [];

  for (const lease of next.leases) {
    if (lease.status !== 'future') continue;
    if (!due(lease, today)) {
      skippedLeaseIds.push(lease.id);
      continue;
    }
    if (approved.size > 0 && !approved.has(lease.id)) {
      skippedLeaseIds.push(lease.id);
      continue;
    }
    if (next.appliedKeys.includes(`activate:${lease.id}`)) {
      skippedLeaseIds.push(lease.id);
      continue;
    }
    lease.status = 'active';
    const unitIds = lease.unit_ids?.length ? lease.unit_ids : [lease.unit_id];
    next.units = next.units.map((unit) => {
      if (!unitIds.includes(unit.id)) return unit;
      const updated: IsolatedUnitRow = {
        ...unit,
        tenant_id: lease.tenant_id,
        unit_status: 'occupied',
        monthly_rent: lease.monthly_rent ?? unit.monthly_rent ?? null,
      };
      return updated;
    });
    next.appliedKeys.push(`activate:${lease.id}`);
    next.history.push({
      at: Date.now(),
      idempotencyKey: `activate:${lease.id}`,
      operation: 'future_lease',
      tenantId: lease.tenant_id,
      unitId: lease.unit_id,
      leaseId: lease.id,
      documentRef: lease.document_ref ?? null,
    });
    activatedLeaseIds.push(lease.id);
  }

  return { state: next, activatedLeaseIds, skippedLeaseIds };
}

export function cancelFutureLease(
  current: IsolatedBusinessState,
  leaseId: string,
): IsolatedBusinessState {
  const next = cloneState(current);
  const lease = next.leases.find((row) => row.id === leaseId);
  if (!lease || lease.status !== 'future') return current;
  lease.status = 'cancelled';
  next.history.push({
    at: Date.now(),
    idempotencyKey: `cancel-future:${leaseId}:${next.history.length}`,
    operation: 'update',
    tenantId: lease.tenant_id,
    unitId: lease.unit_id,
    leaseId: lease.id,
    documentRef: lease.document_ref ?? null,
  });
  return next;
}
