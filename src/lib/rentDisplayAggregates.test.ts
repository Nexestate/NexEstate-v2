import { describe, expect, it } from 'vitest';
import type { Lease } from '../types/domain';
import {
  portfolioIncomeDisplay,
  propertyIncomeDisplay,
  propertyIncomeIsUncertain,
  propertyIncomeUsesUnitFallback,
  unitRentTermsForDisplay,
} from './rentDisplayAggregates';
import { unitRentTermsWithoutLease } from './rentVat';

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
      lease({
        id: 'l1',
        property_id: 'p1',
        monthly_rent: 100,
        monthly_rent_includes_vat: false,
        unit_monthly_rent: 118,
      }),
      lease({ id: 'l2', property_id: 'p2', monthly_rent: 200, include_vat: false }),
    ];
    expect(portfolioIncomeDisplay(leases, true)).toBe(318);
    expect(portfolioIncomeDisplay(leases, false)).toBe(300);
  });

  it('uses unit fallback only when no active leases', () => {
    const leases: Lease[] = [];
    expect(propertyIncomeDisplay(leases, 'p1', true, 500)).toBe(500);
    expect(propertyIncomeUsesUnitFallback(leases, 'p1')).toBe(true);
    expect(propertyIncomeIsUncertain(leases, 'p1', 500)).toBe(true);
  });

  it('marks undetermined VAT on lease missing rate', () => {
    const leases = [
      lease({ id: 'l1', property_id: 'p1', monthly_rent: 100, include_vat: true, vat_rate: null }),
    ];
    expect(propertyIncomeIsUncertain(leases, 'p1')).toBe(true);
    expect(propertyIncomeDisplay(leases, 'p1', true)).toBe(100);
  });

  it('uses without-lease terms for unit display', () => {
    const terms = unitRentTermsForDisplay('u1', []);
    expect(terms.withoutLeaseContext).toBe(unitRentTermsWithoutLease().withoutLeaseContext);
  });
});