import type { Lease, Payment } from '../../types/domain';

export type OccupancyForecastPoint = {
  monthKey: string;
  labelHe: string;
  endingLeases: number;
  remainingActive: number;
};

export type CashflowForecastPoint = {
  monthKey: string;
  labelHe: string;
  projectedIn: number;
  knownOverdue: number;
};

function monthKeyFromDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function labelHe(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y!, (m ?? 1) - 1, 1));
  return d.toLocaleDateString('he-IL', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function leaseActiveInMonth(lease: Pick<Lease, 'start_date' | 'end_date' | 'is_active'>, monthStart: Date, monthEnd: Date): boolean {
  if (lease.is_active === false) return false;
  const ls = lease.start_date ? Date.parse(lease.start_date) : NaN;
  const le = lease.end_date ? Date.parse(lease.end_date) : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(ls)) return false;
  if (ls > monthEnd.getTime()) return false;
  if (le < monthStart.getTime()) return false;
  return true;
}

export function projectOccupancyForecast(
  leases: Pick<Lease, 'id' | 'start_date' | 'end_date' | 'is_active'>[],
  options?: { monthsAhead?: number; from?: Date },
): OccupancyForecastPoint[] {
  const monthsAhead = Math.min(Math.max(options?.monthsAhead ?? 6, 1), 24);
  const from = options?.from ?? new Date();
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const points: OccupancyForecastPoint[] = [];
  for (let i = 0; i < monthsAhead; i += 1) {
    const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 0, 23, 59, 59));
    const key = monthKeyFromDate(monthStart);
    let remaining = 0;
    let ending = 0;
    for (const lease of leases) {
      if (!leaseActiveInMonth(lease, monthStart, monthEnd)) continue;
      remaining += 1;
      const le = lease.end_date ? Date.parse(lease.end_date) : Number.POSITIVE_INFINITY;
      if (Number.isFinite(le) && le <= monthEnd.getTime() && le >= monthStart.getTime()) ending += 1;
    }
    points.push({ monthKey: key, labelHe: labelHe(key), endingLeases: ending, remainingActive: remaining });
  }
  return points;
}

export function projectCashflowForecast(
  leases: Pick<Lease, 'id' | 'monthly_rent' | 'start_date' | 'end_date' | 'is_active'>[],
  payments: Pick<Payment, 'amount' | 'status'>[],
  options?: { monthsAhead?: number; from?: Date },
): CashflowForecastPoint[] {
  const monthsAhead = Math.min(Math.max(options?.monthsAhead ?? 6, 1), 24);
  const from = options?.from ?? new Date();
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const overdue = payments
    .filter((p) => p.status === 'overdue')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const points: CashflowForecastPoint[] = [];
  for (let i = 0; i < monthsAhead; i += 1) {
    const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 0, 23, 59, 59));
    const key = monthKeyFromDate(monthStart);
    let projectedIn = 0;
    for (const lease of leases) {
      if (!leaseActiveInMonth(lease, monthStart, monthEnd)) continue;
      const rent = Number(lease.monthly_rent);
      if (Number.isFinite(rent) && rent > 0) projectedIn += rent;
    }
    points.push({
      monthKey: key,
      labelHe: labelHe(key),
      projectedIn,
      knownOverdue: i === 0 ? overdue : 0,
    });
  }
  return points;
}
