import { describe, expect, it } from 'vitest';
import { buildPortfolioRentInsights, sequentialUnitRentChanges } from './rentChangeReport';
import type { Lease, PropertyUnit } from '../../types/domain';

const leases: Lease[] = [
  {
    id: 'a',
    property_id: 'p1',
    unit_id: 'u1',
    tenant_id: 't1',
    tenant_name: 'א',
    start_date: '2024-01-01',
    end_date: '2024-12-31',
    monthly_rent: 10000,
    is_active: false,
  },
  {
    id: 'b',
    property_id: 'p1',
    unit_id: 'u1',
    tenant_id: 't1',
    tenant_name: 'א',
    start_date: '2025-01-01',
    end_date: '2026-12-31',
    monthly_rent: 11000,
    is_active: true,
  },
];

const units: PropertyUnit[] = [
  { id: 'u1', property_id: 'p1', unit_number: '1', unit_status: 'occupied', area_sqm: 100 },
];

describe('rentChangeReport', () => {
  it('computes sequential unit rent change without inventing history', () => {
    const rows = sequentialUnitRentChanges(leases);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.percentChange).toBeCloseTo(10);
    const insights = buildPortfolioRentInsights(leases, units);
    expect(insights.averagePerSqm).toBe(110);
    expect(insights.pairCount).toBe(1);
  });

  it('returns null change when a unit has only one stored lease', () => {
    const insights = buildPortfolioRentInsights([leases[1]!], units);
    expect(insights.averagePercentChange).toBeNull();
    expect(insights.honestyHe).toContain('אין מספיק');
  });
});
