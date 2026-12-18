import { describe, expect, it } from 'vitest';
import { propertyProfitabilityRows } from './propertyProfitability';
import type { Lease, Payment, PropertyWithUnits } from '../../types/domain';

describe('propertyProfitabilityRows', () => {
  it('separates expected rent, collected payments and overdue amounts', () => {
    const properties = [
      { id: 'p1', title: 'בניין א', occupiedUnits: 1, totalUnits: 2, monthlyIncome: 5000, units: [] },
    ] as unknown as PropertyWithUnits[];
    const leases = [
      {
        id: 'l1',
        property_id: 'p1',
        monthly_rent: 5000,
        include_vat: false,
        is_active: true,
        start_date: '2026-01-01',
        end_date: '2026-12-31',
      },
    ] as Lease[];
    const payments = [
      { id: 'pay1', property_id: 'p1', amount: 5000, status: 'paid', due_date: '2026-12-01' },
      { id: 'pay2', property_id: 'p1', amount: 1200, status: 'overdue', due_date: '2026-11-01' },
    ] as Payment[];

    const [row] = propertyProfitabilityRows(properties, leases, payments, false);
    expect(row?.expectedMonthly).toBe(5000);
    expect(row?.collected).toBe(5000);
    expect(row?.overdue).toBe(1200);
    expect(row?.occupancyPercent).toBe(50);
    expect(row?.variance).toBe(0);
    expect(row?.collectionPercent).toBe(100);
  });
});
