import type { Lease } from '../../types/domain';

export type MonthlyForecastPoint = {
  /** YYYY-MM */
  monthKey: string;
  labelHe: string;
  projectedIncome: number;
  activeLeaseCount: number;
};

function monthKeyFromDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function labelHe(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString('he-IL', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Read-only projection from active leases — no DB writes, no VAT history mutation.
 * Uses contract monthly_rent for months where lease is active overlapping the month.
 */
export function projectLeaseIncomeForecast(
  leases: Pick<Lease, 'id' | 'monthly_rent' | 'start_date' | 'end_date' | 'is_active'>[],
  options?: { monthsAhead?: number; from?: Date },
): MonthlyForecastPoint[] {
  const monthsAhead = Math.min(Math.max(options?.monthsAhead ?? 6, 1), 24);
  const from = options?.from ?? new Date();
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));

  const points: MonthlyForecastPoint[] = [];
  for (let i = 0; i < monthsAhead; i++) {
    const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 0, 23, 59, 59));
    const key = monthKeyFromDate(monthStart);
    let projected = 0;
    let count = 0;
    for (const lease of leases) {
      if (lease.is_active === false) continue;
      const rent = Number(lease.monthly_rent);
      if (!Number.isFinite(rent) || rent <= 0) continue;
      const ls = lease.start_date ? Date.parse(lease.start_date) : NaN;
      const le = lease.end_date ? Date.parse(lease.end_date) : Number.POSITIVE_INFINITY;
      if (!Number.isFinite(ls)) continue;
      if (ls > monthEnd.getTime()) continue;
      if (le < monthStart.getTime()) continue;
      projected += rent;
      count += 1;
    }
    points.push({
      monthKey: key,
      labelHe: labelHe(key),
      projectedIncome: projected,
      activeLeaseCount: count,
    });
  }
  return points;
}
