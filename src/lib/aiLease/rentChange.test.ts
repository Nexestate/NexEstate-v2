import { describe, expect, it } from 'vitest';
import { classifyRentChangeKind, rentPercentChange, resolveRentCalculator, summarizeRentChange } from './rentChange';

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

  it('resolves calculator inputs and flags VAT-only changes', () => {
    const fromPercent = resolveRentCalculator({ previousRent: 10_000, percent: 5, monthsInTerm: 24 });
    expect(fromPercent.summary.newRent).toBe(10_500);
    expect(fromPercent.summary.termDelta).toBe(500 * 24);
    const vatOnly = classifyRentChangeKind({
      previousRent: 10_000,
      newRent: 10_000,
      previousVatRate: 0.17,
      newVatRate: 0.18,
    });
    expect(vatOnly.kind).toBe('vat_only');
    const mixedBasis = resolveRentCalculator({
      previousRent: 10_000,
      newRent: 11_800,
      previousBasis: 'net',
      newBasis: 'gross',
    });
    expect(mixedBasis.conflictHe).toContain('נטו');
  });
});