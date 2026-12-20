import { describe, expect, it } from 'vitest';
import { annualForecastFromLeases, summarizeRevenueVariance } from './revenueVariance';

describe('summarizeRevenueVariance', () => {
  it('flags shortfall months without inflating actuals', () => {
    const out = summarizeRevenueVariance([
      { month: '2026-01', expected: 1000, actual: 1000 },
      { month: '2026-02', expected: 1000, actual: 500 },
    ]);
    expect(out.delta).toBe(-500);
    expect(out.shortfallMonths).toEqual(['2026-02']);
  });
});

describe('annualForecastFromLeases', () => {
  it('sums rent only inside active months of the year', () => {
    const total = annualForecastFromLeases(
      [{ monthly_rent: 100, start_date: '2026-06-01', end_date: '2026-08-31' }],
      2026,
    );
    expect(total).toBe(300);
  });
});