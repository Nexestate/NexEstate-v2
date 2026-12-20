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