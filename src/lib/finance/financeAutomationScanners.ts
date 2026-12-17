import { daysUntilDate, leasesEndingWithin, overduePayments } from '../brokerDashboardInsights';
import type { Lease, Payment } from '../../types/domain';

export const DEFAULT_DEBT_ESCALATION_MIN_DAYS_OVERDUE = 14;

export function paymentsPastDueDays(payment: Payment, today = new Date()): number {
  if (payment.status !== 'overdue') return 0;
  const due = Date.parse(payment.due_date);
  if (!Number.isFinite(due)) return 0;
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((start.getTime() - due) / 86_400_000);
  return days > 0 ? days : 0;
}

export function scanLeasesEndingWithin(leases: Lease[], withinDays: number): Lease[] {
  return leasesEndingWithin(leases, withinDays);
}

export function scanOverduePayments(payments: Payment[]): Payment[] {
  return overduePayments(payments);
}

export function scanDebtEscalationPayments(
  payments: Payment[],
  minDaysOverdue = DEFAULT_DEBT_ESCALATION_MIN_DAYS_OVERDUE,
): Payment[] {
  return overduePayments(payments).filter((p) => paymentsPastDueDays(p) >= minDaysOverdue);
}

function hintDateWithin(iso: string | undefined, withinDays: number): boolean {
  if (!iso) return false;
  const days = daysUntilDate(iso);
  return days >= 0 && days <= withinDays;
}

export function scanIndexationReviewDue(leases: Lease[], withinDays: number): Lease[] {
  return leases.filter(
    (lease) => lease.is_active && hintDateWithin(lease.finance_hints?.indexation_review_date, withinDays),
  );
}

export function scanLeaseOptionExpiry(leases: Lease[], withinDays: number): Lease[] {
  return leases.filter(
    (lease) => lease.is_active && hintDateWithin(lease.finance_hints?.lease_option_deadline, withinDays),
  );
}