import { businessTodayYmd } from '../datetimeIl';
import type { IsolatedBusinessState, IsolatedLeaseRow, IsolatedUnitRow } from './isolatedAtomicSave';

export type FutureActivationConflict = {
  leaseId: string;
  code:
    | 'overlap_unapproved'
    | 'previous_lease_changed'
    | 'unit_property_mismatch'
    | 'competing_future_lease'
    | 'units_unavailable'
    | 'already_ended'
    | 'not_yet_effective';
  messageHe: string;
};

export type FutureActivationResult = {
  state: IsolatedBusinessState;
  activatedLeaseIds: string[];
  skippedLeaseIds: string[];
  blocked: FutureActivationConflict[];
};

function cloneState(state: IsolatedBusinessState): IsolatedBusinessState {
  return structuredClone(state);
}

function due(lease: IsolatedLeaseRow, today: string): boolean {
  return lease.status === 'future' && Boolean(lease.start_date && lease.start_date <= today);
}

function unitIdsOf(lease: IsolatedLeaseRow): string[] {
  return lease.unit_ids?.length ? lease.unit_ids : [lease.unit_id];
}

function occupyingLease(state: IsolatedBusinessState, unitId: string, exceptLeaseId: string): IsolatedLeaseRow | null {
  return (
    state.leases.find(
      (row) =>
        row.id !== exceptLeaseId &&
        (row.unit_id === unitId || row.unit_ids?.includes(unitId)) &&
        row.status !== 'ended' &&
        row.status !== 'cancelled' &&
        row.status !== 'future',
    ) ?? null
  );
}

export function evaluateFutureLeaseActivation(
  state: IsolatedBusinessState,
  lease: IsolatedLeaseRow,
  today: string,
): FutureActivationConflict | null {
  if (!due(lease, today)) {
    return {
      leaseId: lease.id,
      code: 'not_yet_effective',
      messageHe: 'אין להחליף שוכר לפני מועד התחולה המאושר.',
    };
  }

  if (lease.end_date && lease.end_date < today) {
    return { leaseId: lease.id, code: 'already_ended', messageHe: 'תקופת החוזה הסתיימה. נדרשת בדיקה ידנית.' };
  }
  const unitIds = unitIdsOf(lease);
  const competing = state.leases.find(
    (row) =>
      row.id !== lease.id &&
      row.status === 'future' &&
      unitIds.some((unitId) => row.unit_id === unitId || row.unit_ids?.includes(unitId)),
  );
  if (competing) {
    return {
      leaseId: lease.id,
      code: 'competing_future_lease',
      messageHe: 'קיים חוזה עתידי מתחרה על אחת היחידות. ההפעלה נעצרה.',
    };
  }

  for (const unitId of unitIds) {
    const unit = state.units.find((row) => row.id === unitId);
    if (!unit) {
      return {
        leaseId: lease.id,
        code: 'units_unavailable',
        messageHe: 'אחת היחידות בחוזה אינה זמינה לפי התוכנית המאושרת.',
      };
    }
    if (lease.property_id && unit.property_id && lease.property_id !== unit.property_id) {
      return {
        leaseId: lease.id,
        code: 'unit_property_mismatch',
        messageHe: 'היחידה אינה משויכת עוד לנכס שאושר. ההפעלה נעצרה.',
      };
    }
    const current = occupyingLease(state, unitId, lease.id);
    if (current) {
      if (lease.approved_prior_lease_id && current.id !== lease.approved_prior_lease_id) {
        return {
          leaseId: lease.id,
          code: 'previous_lease_changed',
          messageHe: 'החוזה הקודם הוחלף או השתנה מאז האישור. ההפעלה נעצרה.',
        };
      }
      const currentEnd = current.agreed_end_date ?? current.end_date ?? null;
      if (lease.approved_prior_end_date && currentEnd && currentEnd !== lease.approved_prior_end_date) {
        return {
          leaseId: lease.id,
          code: 'previous_lease_changed',
          messageHe: 'החוזה הקודם הוארך או השתנה מאז האישור. ההפעלה נעצרה.',
        };
      }
      if (
        lease.approved_prior_lease_version != null &&
        current.version !== lease.approved_prior_lease_version &&
        currentEnd !== lease.approved_prior_end_date
      ) {
        return {
          leaseId: lease.id,
          code: 'previous_lease_changed',
          messageHe: 'החוזה הקודם הוארך או השתנה מאז האישור. ההפעלה נעצרה.',
        };
      }
      const agreedEnd = current.agreed_end_date ?? lease.approved_prior_end_date ?? current.end_date;
      if (!agreedEnd) {
        return {
          leaseId: lease.id,
          code: 'overlap_unapproved',
          messageHe: 'לחוזה הקודם אין תאריך סיום. אין להפעיל חוזה עתידי לפני סיום מאושר.',
        };
      }
      if (agreedEnd && lease.start_date && agreedEnd >= lease.start_date) {
        return {
          leaseId: lease.id,
          code: 'overlap_unapproved',
          messageHe: 'קיימת חפיפה לא מאושרת עם החוזה הקודם. ההפעלה נעצרה.',
        };
      }
      if (current.tenant_id && current.tenant_id !== lease.tenant_id && !agreedEnd) {
        return {
          leaseId: lease.id,
          code: 'overlap_unapproved',
          messageHe: 'היחידה עדיין משויכת לשוכר קודם בלי מועד סיום מאושר.',
        };
      }
    } else if (unit.tenant_id && unit.tenant_id !== lease.tenant_id && unit.unit_status === 'occupied') {
      return {
        leaseId: lease.id,
        code: 'units_unavailable',
        messageHe: 'היחידה תפוסה ואינה זמינה לפי התוכנית המאושרת.',
      };
    }
  }
  return null;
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
  const blocked: FutureActivationConflict[] = [];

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
    const conflict = evaluateFutureLeaseActivation(next, lease, today);
    if (conflict && conflict.code !== 'not_yet_effective') {
      blocked.push(conflict);
      skippedLeaseIds.push(lease.id);
      continue;
    }
    lease.status = 'active';
    const unitIds = unitIdsOf(lease);
    const prior = lease.approved_prior_lease_id
      ? next.leases.find((row) => row.id === lease.approved_prior_lease_id)
      : occupyingLease(next, lease.unit_id, lease.id);
    if (prior && prior.id !== lease.id) {
      prior.status = 'ended';
      prior.agreed_end_date = prior.agreed_end_date ?? lease.approved_prior_end_date ?? prior.end_date;
    }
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
      previousTenantId: prior?.tenant_id ?? null,
      previousLeaseId: prior?.id ?? null,
      propertyId: lease.property_id ?? null,
      unitIds,
      effectiveDate: lease.start_date ?? today,
      reason: 'future_lease_activation',
      before: { tenantId: prior?.tenant_id ?? null, leaseId: prior?.id ?? null },
      after: { tenantId: lease.tenant_id, leaseId: lease.id },
      linkedDocuments: lease.document_ref ? [lease.document_ref] : [],
      catalogTenantId: lease.catalogTenantId ?? null,
      catalogUnitId: lease.catalogUnitId ?? null,
      catalogLeaseId: lease.catalogLeaseId ?? null,
      catalogPropertyId: lease.catalogPropertyId ?? null,
    });
    activatedLeaseIds.push(lease.id);
  }

  return { state: next, activatedLeaseIds, skippedLeaseIds, blocked };
}

export function cancelFutureLease(
  current: IsolatedBusinessState,
  leaseId: string,
  options?: { actorUserId?: string | null; notes?: string | null },
): IsolatedBusinessState {
  const next = cloneState(current);
  const lease = next.leases.find((row) => row.id === leaseId);
  if (!lease || lease.status !== 'future') return current;
  lease.status = 'cancelled';
  next.history.push({
    at: Date.now(),
    idempotencyKey: `cancel-future:${leaseId}:${next.history.length}`,
    operation: 'future_cancellation',
    tenantId: lease.tenant_id,
    unitId: lease.unit_id,
    leaseId: lease.id,
    documentRef: lease.document_ref ?? null,
    propertyId: lease.property_id ?? null,
    unitIds: unitIdsOf(lease),
    effectiveDate: lease.start_date ?? null,
    actorUserId: options?.actorUserId ?? null,
    reason: 'cancel_future_lease',
    notes: options?.notes ?? null,
    linkedDocuments: lease.document_ref ? [lease.document_ref] : [],
    catalogTenantId: lease.catalogTenantId ?? null,
    catalogUnitId: lease.catalogUnitId ?? null,
    catalogLeaseId: lease.catalogLeaseId ?? null,
    catalogPropertyId: lease.catalogPropertyId ?? null,
  });
  return next;
}
