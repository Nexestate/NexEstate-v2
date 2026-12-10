import { describe, expect, it } from 'vitest';
import { computeBrokerageCommissionPreview } from './brokerageCommission';

describe('computeBrokerageCommissionPreview', () => {
  it('percentage excluding vat', () => {
    const r = computeBrokerageCommissionPreview({
      commissionType: 'percentage',
      commissionPercent: 2,
      fixedAmount: 0,
      rentMonths: 0,
      monthlyRent: 0,
      dealPrice: 1_000_000,
      vatMode: 'excluding',
    });
    expect(r.base).toBe(20_000);
    expect(r.total).toBeGreaterThan(r.base);
  });

  it('rent months commission', () => {
    const r = computeBrokerageCommissionPreview({
      commissionType: 'rent_months',
      commissionPercent: 0,
      fixedAmount: 0,
      rentMonths: 1.5,
      monthlyRent: 8000,
      dealPrice: 0,
      vatMode: 'exempt',
    });
    expect(r.base).toBe(12_000);
  });
});