import { describe, expect, it } from 'vitest';
import {
  displayRentAmount,
  grossFromNet,
  rentVatStorageKey,
  resolveRentVatTerms,
  roundMoney,
  sumDisplayRent,
} from './rentVat';

describe('rentVat', () => {
  it('treats stored rent as net when include_vat is true', () => {
    const terms = resolveRentVatTerms({ include_vat: true, vat_rate: 18 });
    expect(displayRentAmount(100, terms, true)).toBe(118);
    expect(displayRentAmount(100, terms, false)).toBe(100);
  });

  it('leaves rent unchanged when not vat liable', () => {
    const terms = resolveRentVatTerms({ include_vat: false, vat_rate: 18 });
    expect(displayRentAmount(100, terms, true)).toBe(100);
    expect(displayRentAmount(100, terms, false)).toBe(100);
  });

  it('does not gross-up when include_vat without rate', () => {
    const terms = resolveRentVatTerms({ include_vat: true, vat_rate: null });
    expect(terms.vatRateUndetermined).toBe(true);
    expect(displayRentAmount(100, terms, true)).toBe(100);
  });

  it('preserves historical 17% rate on existing leases', () => {
    const terms = resolveRentVatTerms({ include_vat: true, vat_rate: 17 });
    expect(displayRentAmount(100, terms, true)).toBe(117);
  });

  it('sums multiple leases with different vat rates', () => {
    const total = sumDisplayRent(
      [
        { amount: 100, terms: resolveRentVatTerms({ include_vat: true, vat_rate: 18 }) },
        { amount: 200, terms: resolveRentVatTerms({ include_vat: false }) },
      ],
      true,
    );
    expect(total).toBe(roundMoney(118 + 200));
  });

  it('matches import sample net to gross at 18%', () => {
    expect(grossFromNet(889.83, 18)).toBe(1050.0);
  });

  it('uses distinct storage keys per user id', () => {
    expect(rentVatStorageKey('user-a')).toContain('user-a');
    expect(rentVatStorageKey('user-b')).toContain('user-b');
    expect(rentVatStorageKey('user-a')).not.toBe(rentVatStorageKey('user-b'));
    expect(rentVatStorageKey(null)).toBe(rentVatStorageKey(undefined));
  });

  it('does not mutate stored amount when toggling display', () => {
    const stored = 889.83;
    const terms = resolveRentVatTerms({ include_vat: true, vat_rate: 18 });
    const withVat = displayRentAmount(stored, terms, true);
    const withoutVat = displayRentAmount(stored, terms, false);
    expect(withVat).not.toBe(stored);
    expect(withoutVat).toBe(stored);
  });
});