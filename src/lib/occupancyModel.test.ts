import { describe, expect, it } from 'vitest';
import { deriveUnitOccupancy, occupancyExceptions, occupancyLabelHe } from './occupancyModel';

describe('occupancyModel', () => {
  it('keeps an expired active lease open instead of vacating the unit', () => {
    const derived = deriveUnitOccupancy(
      { id: 'u1', unit_status: 'occupied', status: 'available', tenant_id: undefined },
      [{ unit_id: 'u1', is_active: true, start_date: '2024-01-01', end_date: '2025-01-01' }],
    );
    expect(derived).toBe('occupied_expired_open_lease');
  });

  it('reports dual status mismatch without mutating records', () => {
    const rows = occupancyExceptions(
      [{ id: 'u1', unit_number: '3', unit_status: 'occupied', status: 'available' }],
      [{ unit_id: 'u1', is_active: true, start_date: '2026-01-01', end_date: '2027-01-01' }],
    );
    expect(rows.some((r) => r.kind === 'dual_status_mismatch')).toBe(true);
  });

  it('labels occupancy from leases and effective dates', () => {
    expect(occupancyLabelHe('future_lease')).toBe('חוזה עתידי');
    expect(occupancyLabelHe('occupied_expired_open_lease')).toBe('חוזה פג שעדיין פתוח');
  });
});
