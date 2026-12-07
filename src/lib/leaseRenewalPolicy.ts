import type { Lease } from '../types/domain';

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function renewalStartIsFuture(startDate: string, today = todayIsoDate()): boolean {
  return startDate > today;
}

/** Previous lease stays active until the renewal period actually starts. */
export function effectiveClosePrevious(closeRequested: boolean, startDate: string, today = todayIsoDate()): boolean {
  return closeRequested && !renewalStartIsFuture(startDate, today);
}

/** Future renewals are stored inactive so dashboards do not double-count rent. */
export function renewalLeaseIsActive(startDate: string, today = todayIsoDate()): boolean {
  return !renewalStartIsFuture(startDate, today);
}

export function validateRenewalDateRange(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) return 'יש למלא תאריכי התחלה וסיום';
  if (endDate < startDate) return 'תאריך הסיום חייב להיות אחרי תאריך ההתחלה';
  return null;
}

export function hasActiveLeaseConflict(
  leases: Pick<Lease, 'id' | 'unit_id' | 'is_active'>[],
  unitId: string | undefined,
  excludeLeaseIds: string[],
  newLeaseWillBeActive: boolean,
): string | null {
  if (!newLeaseWillBeActive || !unitId) return null;
  const exclude = new Set(excludeLeaseIds);
  const conflict = leases.find((l) => l.is_active && l.unit_id === unitId && !exclude.has(l.id));
  if (conflict) return 'כבר קיים חוזה פעיל ליחידה זו. סגרו אותו לפני הפעלת חוזה חדש.';
  return null;
}