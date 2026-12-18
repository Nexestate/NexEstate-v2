import { describe, expect, it } from 'vitest';
import {
  israelStandardVatRatePercentNow,
  israelVatRatePercentOn,
  resolveVatRateForCharge,
} from './vatRates';

describe('vatRates', () => {
  it('keeps 17% before 2025 and 18% from 1 Jan 2025', () => {
    expect(israelVatRatePercentOn('2024-12-31')).toBe(17);
    expect(israelVatRatePercentOn('2025-01-01')).toBe(18);
    expect(israelVatRatePercentOn('2026-12-18')).toBe(18);
  });

  it('does not replace a stored historical rate', () => {
    expect(
      resolveVatRateForCharge({ storedRatePercent: 17, chargeDate: '2026-06-01' }),
    ).toEqual({ ratePercent: 17, source: 'stored' });
  });

  it('uses the schedule for a new charge with no stored rate', () => {
    expect(resolveVatRateForCharge({ chargeDate: '2024-06-01' }).ratePercent).toBe(17);
    expect(resolveVatRateForCharge({ chargeDate: '2025-03-01' }).ratePercent).toBe(18);
    expect(israelStandardVatRatePercentNow(new Date('2026-12-18T10:00:00Z'))).toBe(18);
  });
});
