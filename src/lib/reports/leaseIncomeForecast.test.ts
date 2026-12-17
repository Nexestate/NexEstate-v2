import { describe, expect, it } from 'vitest';
import { projectLeaseIncomeForecast } from './leaseIncomeForecast';

describe('projectLeaseIncomeForecast', () => {
  it('projects rent for overlapping active leases only', () => {
    const from = new Date(Date.UTC(2026, 0, 15));
    const points = projectLeaseIncomeForecast(
      [
        {
          id: '1',
          monthly_rent: 1000,
          start_date: '2025-01-01',
          end_date: '2026-06-30',
          is_active: true,
        },
        {
          id: '2',
          monthly_rent: 500,
          start_date: '2026-03-01',
          end_date: '2026-12-31',
          is_active: true,
        },
        {
          id: '3',
          monthly_rent: 9999,
          start_date: '2024-01-01',
          end_date: '2024-12-31',
          is_active: true,
        },
      ],
      { monthsAhead: 3, from },
    );
    expect(points).toHaveLength(3);
    expect(points[0].projectedIncome).toBe(1000);
    expect(points[0].activeLeaseCount).toBe(1);
    expect(points[2].projectedIncome).toBe(1500);
    expect(points[2].activeLeaseCount).toBe(2);
  });

  it('skips inactive and invalid rent', () => {
    const points = projectLeaseIncomeForecast(
      [
        { id: 'a', monthly_rent: 100, start_date: '2020-01-01', end_date: '2099-01-01', is_active: false },
        { id: 'b', monthly_rent: 0, start_date: '2020-01-01', end_date: '2099-01-01', is_active: true },
      ],
      { monthsAhead: 1, from: new Date(Date.UTC(2026, 5, 1)) },
    );
    expect(points[0].projectedIncome).toBe(0);
  });
});
