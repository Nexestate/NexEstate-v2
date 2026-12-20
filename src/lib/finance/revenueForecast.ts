import type { MonthlyRevenuePoint } from './revenueVariance';
import { buildMonthlyVariancePoints } from './revenueVariance';

export type ForecastHorizon = 3 | 6 | 12;

export type ForecastPoint = MonthlyRevenuePoint & { kind: 'historical' | 'projected' };

export function projectRevenueHorizon(
  leases: Array<{
    monthly_rent: number;
    start_date: string;
    end_date: string | null;
    is_active: boolean;
  }>,
  payments: Array<{
    status: string;
    amount: number;
    due_date: string;
    paid_at?: string | null;
    payment_date?: string | null;
  }>,
  horizonMonths: ForecastHorizon,
  anchor: Date = new Date(),
): ForecastPoint[] {
  const start = new Date(anchor.getFullYear(), anchor.getMonth() - (horizonMonths - 1), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + horizonMonths, 0);
  const history = buildMonthlyVariancePoints(leases, payments, { start, end });
  const nowYm = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}`;

  return history.map((p) => ({
    ...p,
    kind: p.month <= nowYm ? 'historical' : 'projected',
    actual: p.month <= nowYm ? p.actual : 0,
  }));
}

export function sumExpected(points: ForecastPoint[]): number {
  return points.reduce((s, p) => s + p.expected, 0);
}

export function sumCollected(points: ForecastPoint[]): number {
  return points.reduce((s, p) => s + p.actual, 0);
}