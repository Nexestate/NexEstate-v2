import { describe, expect, it } from 'vitest';
import {
  historyPeriodLabel,
  historyRentLabel,
  historyTenantLabel,
  historyUnitLabel,
} from './rentalHistoryDisplay';

const liveRow = {
  tenantId: 'tenant-new',
  previousTenantId: 'tenant-old',
  unitId: 'unit-1',
  before: {
    tenant: { id: 'tenant-old', full_name: 'שוכר קודם' },
    previous_tenant: { id: 'tenant-old', full_name: 'שוכר קודם' },
    lease: { monthly_rent: 4000, start_date: '2024-01-01', end_date: '2025-12-31' },
    unit: { id: 'unit-1' },
  },
  after: {
    tenant: { id: 'tenant-new', full_name: 'שוכר חדש' },
    previous_tenant: { id: 'tenant-old', full_name: 'שוכר קודם' },
    lease: { monthly_rent: 4500, start_date: '2026-01-01', end_date: '2027-12-31' },
    unit: { id: 'unit-1' },
  },
};

describe('rentalHistoryDisplay', () => {
  it('reads live snapshot names instead of raw ids', () => {
    expect(historyTenantLabel(liveRow, 'tenant-old')).toBe('שוכר קודם');
    expect(historyTenantLabel(liveRow, 'tenant-new')).toBe('שוכר חדש');
    expect(historyRentLabel(liveRow.after)).toBe('4500 ₪');
    expect(historyPeriodLabel(liveRow.after)).toBe('2026-01-01 – 2027-12-31');
  });

  it('falls back to catalog unit numbers', () => {
    expect(historyUnitLabel(liveRow, { units: { 'unit-1': '12' } })).toBe('12');
  });
});
