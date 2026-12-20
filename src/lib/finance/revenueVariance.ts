export type MonthlyRevenuePoint = {
  month: string; // YYYY-MM
  expected: number;
  actual: number;
};

export type RevenueVarianceSummary = {
  expectedTotal: number;
  actualTotal: number;
  delta: number;
  variancePercent: number | null;
  shortfallMonths: string[];
};

/** Sum expected vs collected amounts; no invented actuals — pass zeros when unknown. */
export function summarizeRevenueVariance(points: MonthlyRevenuePoint[]): RevenueVarianceSummary {
  let expectedTotal = 0;
  let actualTotal = 0;
  const shortfallMonths: string[] = [];

  for (const p of points) {
    expectedTotal += p.expected;
    actualTotal += p.actual;
    if (p.expected > 0 && p.actual + 0.009 < p.expected) {
      shortfallMonths.push(p.month);
    }
  }

  const delta = actualTotal - expectedTotal;
  const variancePercent =
    expectedTotal > 0 ? Math.round((delta / expectedTotal) * 1000) / 10 : null;

  return { expectedTotal, actualTotal, delta, variancePercent, shortfallMonths };
}

function ym(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function enumerateMonths(range: { start: Date; end: Date }): string[] {
  const out: string[] = [];
  const cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
  const endYm = ym(range.end);
  while (ym(cursor) <= endYm) {
    out.push(ym(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

function leaseActiveInMonth(
  lease: { start_date: string; end_date: string | null; is_active: boolean },
  month: string,
): boolean {
  if (!lease.is_active) return false;
  const start = lease.start_date.slice(0, 7);
  const end = (lease.end_date ?? '2099-12').slice(0, 7);
  return month >= start && month <= end;
}

export function buildMonthlyVariancePoints(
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
  range: { start: Date; end: Date } | null,
): MonthlyRevenuePoint[] {
  const fallbackEnd = new Date();
  const fallbackStart = new Date(fallbackEnd.getFullYear(), fallbackEnd.getMonth() - 2, 1);
  const months = range ? enumerateMonths(range) : enumerateMonths({ start: fallbackStart, end: fallbackEnd });

  return months.map((month) => {
    const expected = leases
      .filter((l) => leaseActiveInMonth(l, month))
      .reduce((sum, l) => sum + (l.monthly_rent > 0 ? l.monthly_rent : 0), 0);
    const actual = payments
      .filter((p) => {
        if (p.status !== 'paid') return false;
        const ref = (p.paid_at ?? p.payment_date ?? p.due_date).slice(0, 7);
        return ref === month;
      })
      .reduce((sum, p) => sum + p.amount, 0);
    return { month, expected, actual };
  });
}

export function annualForecastFromLeases(
  leases: Array<{ monthly_rent: number | null; start_date: string; end_date: string | null }>,
  year: number,
): number {
  let total = 0;
  for (const lease of leases) {
    if (lease.monthly_rent == null || lease.monthly_rent <= 0) continue;
    const start = lease.start_date.slice(0, 7);
    const endYmd = lease.end_date ?? `${year}-12-31`;
    const end = endYmd.slice(0, 7);
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, '0')}`;
      if (ym >= start && ym <= end) total += lease.monthly_rent;
    }
  }
  return total;
}