import { describe, expect, it } from 'vitest';
import { projectCashflowForecast, projectOccupancyForecast } from './occupancyCashflowForecast';

describe('occupancy and cashflow forecasts', () => {
  const from = new Date(Date.UTC(2026, 0, 15));
  const leases = [
    {
      id: '1',
      monthly_rent: 1000,
      start_date: '2025-01-01',
      end_date: '2026-02-28',
      is_active: true,
    },
  ];

  it('counts leases ending in the month', () => {
    const points = projectOccupancyForecast(leases, { monthsAhead: 3, from });
    expect(points[1]?.endingLeases).toBe(1);
  });

  it('projects contractual cash-in and known overdue on the first month', () => {
    const points = projectCashflowForecast(leases, [{ amount: 200, status: 'overdue' }], {
      monthsAhead: 2,
      from,
    });
    expect(points[0]?.projectedIn).toBe(1000);
    expect(points[0]?.knownOverdue).toBe(200);
    expect(points[1]?.knownOverdue).toBe(0);
  });
});
