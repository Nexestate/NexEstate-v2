import { describe, expect, it } from 'vitest';
import { projectRevenueHorizon, sumExpected } from './revenueForecast';

describe('projectRevenueHorizon', () => {
  it('labels future months as projected without faking actuals', () => {
    const points = projectRevenueHorizon(
      [{ monthly_rent: 100, start_date: '2020-01-01', end_date: '2099-01-01', is_active: true }],
      [],
      3,
      new Date('2026-06-15'),
    );
    expect(sumExpected(points)).toBeGreaterThan(0);
    const future = points.filter((p) => p.kind === 'projected');
    expect(future.every((p) => p.actual === 0)).toBe(true);
  });
});