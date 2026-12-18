import { describe, expect, it } from 'vitest';
import { rentPercentChange, summarizeRentChange } from './rentChange';

describe('rentChange', () => {
  it('computes percent increase', () => {
    expect(rentPercentChange(10_000, 11_000)).toBeCloseTo(10, 4);
  });

  it('returns null for zero baseline', () => {
    expect(rentPercentChange(0, 5000)).toBeNull();
  });

  it('summarizes monthly and annual deltas', () => {
    const s = summarizeRentChange({ previousRent: 18_500, newRent: 20_350, monthsInTerm: 36 });
    expect(s.monthlyDelta).toBe(1850);
    expect(s.annualDelta).toBe(1850 * 12);
    expect(s.percentChange).toBeCloseTo(10, 4);
  });
});