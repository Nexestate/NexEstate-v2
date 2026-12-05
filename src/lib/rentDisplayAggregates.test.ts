import { describe, expect, it } from 'vitest';
import type { Lease } from '../types/domain';
import { portfolioIncomeDisplay, propertyIncomeDisplay } from './rentDisplayAggregates';

const lease = (partial: Partial<Lease> & Pick<Lease, 'id' | 'property_id' | 'monthly_rent'>): Lease => ({
  tenant_id: 't1',
  tenant_name: 'Test',
  start_date: '2025-01-01',
  end_date: '2026-01-01',
  is_active: true,
  include_vat: true,
  vat_rate: 18,
  ...partial,
});

describe('rentDisplayAggregates', () => {
  it('sums per-lease VAT for portfolio', () => {
    const leases = [
      lease({ id: 'l1', property_id: 'p1', monthly_rent: 100 }),
      lease({ id: 'l2', property_id: 'p2', monthly_rent: 200, include_vat: false }),
    ];
    expect(portfolioIncomeDisplay(leases, true)).toBe(318);
    expect(portfolioIncomeDisplay(leases, false)).toBe(300);
  });

  it('uses unit fallback only when no active leases', () => {
    const leases: Lease[] = [];
    expect(propertyIncomeDisplay(leases, 'p1', true, 500)).toBe(500);
  });
});