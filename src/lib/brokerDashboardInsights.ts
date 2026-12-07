import { leaseRentDisplayRow } from './leaseRentDisplay';
import { sumDisplayRent } from './rentVat';
import type { Lease, Payment, PropertyWithUnits } from '../types/domain';

const MS_DAY = 86_400_000;

export function daysUntilDate(iso: string): number {
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) return Number.POSITIVE_INFINITY;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((end - today.getTime()) / MS_DAY);
}

export function activeLeases(leases: Lease[]): Lease[] {
  return leases.filter((l) => l.is_active);
}

export function leasesEndingWithin(leases: Lease[], withinDays: number): Lease[] {
  return activeLeases(leases).filter((l) => {
    const d = daysUntilDate(l.end_date);
    return d >= 0 && d <= withinDays;
  });
}

export function overduePayments(payments: Payment[]): Payment[] {
  return payments.filter((p) => p.status === 'overdue');
}

export function pendingPayments(payments: Payment[]): Payment[] {
  return payments.filter((p) => p.status === 'pending' || p.status === 'pending_verification');
}

export function openTasksCount(tasks: { status: string }[]): number {
  return tasks.filter((t) => t.status !== 'done').length;
}

export function vacantUnitsFromProperties(properties: PropertyWithUnits[]): number {
  return properties.reduce(
    (sum, p) => sum + Math.max(0, (p.totalUnits ?? 0) - (p.occupiedUnits ?? 0)),
    0,
  );
}

export function contractMonthlyIncome(leases: Lease[], showIncludingVat: boolean): number {
  return sumDisplayRent(
    activeLeases(leases).map((l) => leaseRentDisplayRow(l)),
    showIncludingVat,
  );
}

export type PropertyIncomeBucket = {
  propertyId: string;
  title: string;
  amount: number;
};

export function incomeByProperty(
  leases: Lease[],
  properties: PropertyWithUnits[],
  showIncludingVat: boolean,
): PropertyIncomeBucket[] {
  const byId = new Map<string, PropertyIncomeBucket>();
  for (const p of properties) {
    byId.set(p.id, { propertyId: p.id, title: p.title, amount: 0 });
  }
  for (const lease of activeLeases(leases)) {
    const bucket = byId.get(lease.property_id);
    if (!bucket) continue;
    const row = leaseRentDisplayRow(lease);
    bucket.amount += sumDisplayRent([row], showIncludingVat);
  }
  return [...byId.values()]
    .filter((b) => b.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export function sumPaymentAmounts(payments: Payment[]): number {
  return payments.reduce((s, p) => s + (p.amount ?? 0), 0);
}