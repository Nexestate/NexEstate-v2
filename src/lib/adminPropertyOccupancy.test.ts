import { describe, expect, it } from 'vitest';
import { summarizePropertyOccupancy } from './adminPropertyOccupancy';
import type { PropertyUnit } from '../types/domain';

function unit(status: PropertyUnit['unit_status'], n: string): PropertyUnit {
  return {
    id: n,
    property_id: 'p1',
    unit_number: n,
    unit_status: status,
    monthly_rent: undefined,
    area_sqm: undefined,
    tenant_id: undefined,
    tenant_name: undefined,
    lease_id: undefined,
    unit_name: undefined,
  };
}

describe('summarizePropertyOccupancy', () => {
  it('aggregates unit status counts and occupancy percent', () => {
    const summary = summarizePropertyOccupancy([
      unit('occupied', '1'),
      unit('occupied', '2'),
      unit('available', '3'),
      unit('maintenance', '4'),
    ]);
    expect(summary.totalUnits).toBe(4);
    expect(summary.occupiedUnits).toBe(2);
    expect(summary.occupancyPercent).toBe(50);
    expect(summary.vacantUnits).toBe(2);
    expect(summary.breakdown.find((r) => r.status === 'maintenance')?.count).toBe(1);
  });
});