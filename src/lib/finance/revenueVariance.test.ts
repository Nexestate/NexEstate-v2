import { describe, expect, it } from 'vitest';
import {
  annualForecastFromLeases,
  buildMonthlyVariancePoints,
  summarizeRevenueVariance,
} from './revenueVariance';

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

describe('buildMonthlyVariancePoints', () => {
  it('does not treat expected as actual', () => {
    const points = buildMonthlyVariancePoints(
      [{ monthly_rent: 1000, start_date: '2026-01-01', end_date: '2026-12-31', is_active: true }],
      [{ status: 'paid', amount: 400, due_date: '2026-01-10', paid_at: '2026-01-12' }],
      { start: new Date('2026-01-01'), end: new Date('2026-01-31') },
    );
    expect(points[0].expected).toBe(1000);
    expect(points[0].actual).toBe(400);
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