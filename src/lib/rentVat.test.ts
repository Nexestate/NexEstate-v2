import { describe, expect, it } from 'vitest';
import { unitRentDisplayAmount } from './rentDisplayAggregates';
import type { Lease } from '../types/domain';
import {
  displayRentAmount,
  grossFromNet,
  inferRentAmountBasis,
  leaseDisplayTerms,
  netFromGross,
  rentAmountCaption,
  rentVatStorageKey,
  resolveRentVatTerms,
  roundMoney,
  sumDisplayRent,
} from './rentVat';

describe('rentVat', () => {
  it('treats stored rent as net when basis is explicit or amount is fractional', () => {
    const explicit = leaseDisplayTerms({
      include_vat: true,
      vat_rate: 18,
      monthly_rent: 100,
      monthly_rent_includes_vat: false,
    });
    expect(displayRentAmount(100, explicit, true)).toBe(118);
    expect(displayRentAmount(100, explicit, false)).toBe(100);

    const fractional = leaseDisplayTerms({ include_vat: true, vat_rate: 18, monthly_rent: 100.5 });
    expect(inferRentAmountBasis(100.5, { include_vat: true, vat_rate: 18 })).toBe('net');
    expect(displayRentAmount(100.5, fractional, true)).toBe(118.59);
  });

  it('does not infer net from whole numbers without unit context', () => {
    const terms = leaseDisplayTerms({ include_vat: true, vat_rate: 18, monthly_rent: 4590 });
    expect(terms.rentBasis).toBe('uncertain');
    expect(displayRentAmount(4590, terms, true)).toBe(4590);
  });

  it('treats stored rent as gross when it matches unit marketing rent', () => {
    const terms = leaseDisplayTerms(
      { include_vat: true, vat_rate: 18, monthly_rent: 1600 },
      1600,
    );
    expect(inferRentAmountBasis(1600, { include_vat: true, vat_rate: 18 }, 1600)).toBe('gross');
    expect(displayRentAmount(1600, terms, true)).toBe(1600);
    expect(displayRentAmount(1600, terms, false)).toBe(1355.93);
  });

  it('production unit 10: gross 1110 stored on unit/lease sync', () => {
    const terms = leaseDisplayTerms(
      { include_vat: true, vat_rate: 18, monthly_rent: 1110 },
      1110,
    );
    expect(displayRentAmount(1110, terms, true)).toBe(1110);
    expect(displayRentAmount(1110, terms, false)).toBe(940.68);
  });

  it('import-style net lease with gross unit amount', () => {
    const terms = leaseDisplayTerms(
      { include_vat: true, vat_rate: 18, monthly_rent: 1355.93 },
      1600,
    );
    expect(displayRentAmount(1355.93, terms, true)).toBe(1600);
    expect(displayRentAmount(1355.93, terms, false)).toBe(1355.93);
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
    const terms = leaseDisplayTerms({
      include_vat: true,
      vat_rate: 17,
      monthly_rent: 100,
      monthly_rent_includes_vat: false,
    });
    expect(displayRentAmount(100, terms, true)).toBe(117);
  });

  it('uses lease amount for unit card not unit marketing rent', () => {
    const lease: Lease = {
      id: 'l1',
      property_id: 'p1',
      unit_id: 'u1',
      tenant_id: 't1',
      tenant_name: 'Test',
      start_date: '2025-01-01',
      end_date: '2026-01-01',
      monthly_rent: 1355.93,
      is_active: true,
      include_vat: true,
      vat_rate: 18,
    };
    const displayed = unitRentDisplayAmount({ id: 'u1', monthly_rent: 1600 }, [lease], true);
    expect(displayed).toBe(1600);
  });

  it('sums multiple leases with different vat rates', () => {
    const total = sumDisplayRent(
      [
        {
          amount: 100,
          terms: leaseDisplayTerms({
            include_vat: true,
            vat_rate: 18,
            monthly_rent: 100,
            monthly_rent_includes_vat: false,
          }),
        },
        { amount: 200, terms: resolveRentVatTerms({ include_vat: false }) },
      ],
      true,
    );
    expect(total).toBe(roundMoney(118 + 200));
  });

  it('matches import sample net to gross at 18%', () => {
    expect(grossFromNet(889.83, 18)).toBe(1050.0);
    expect(netFromGross(1110, 18)).toBe(940.68);
    expect(netFromGross(1600, 18)).toBe(1355.93);
  });

  it('uses distinct storage keys per user id', () => {
    expect(rentVatStorageKey('user-a')).toContain('user-a');
    expect(rentVatStorageKey('user-b')).toContain('user-b');
    expect(rentVatStorageKey('user-a')).not.toBe(rentVatStorageKey('user-b'));
    expect(rentVatStorageKey(null)).toBe(rentVatStorageKey(undefined));
  });

  it('does not mutate stored amount when toggling display', () => {
    const stored = 889.83;
    const terms = leaseDisplayTerms({ include_vat: true, vat_rate: 18, monthly_rent: stored });
    const withVat = displayRentAmount(stored, terms, true);
    const withoutVat = displayRentAmount(stored, terms, false);
    expect(withVat).toBe(1050);
    expect(withoutVat).toBe(stored);
  });

  it('owner gross 1600/4500 never doubles VAT in gross mode', () => {
    for (const amount of [1600, 4500]) {
      const terms = leaseDisplayTerms({
        include_vat: true,
        vat_rate: 18,
        monthly_rent: amount,
        monthly_rent_amount_basis: 'gross',
      });
      expect(displayRentAmount(amount, terms, true)).toBe(amount);
      expect(displayRentAmount(amount, terms, false)).toBe(netFromGross(amount, 18));
    }
  });

  it('owner net 1000 at 18% displays 1180 gross', () => {
    const terms = leaseDisplayTerms({
      include_vat: true,
      vat_rate: 18,
      monthly_rent: 1000,
      monthly_rent_amount_basis: 'net',
    });
    expect(displayRentAmount(1000, terms, true)).toBe(1180);
    expect(displayRentAmount(1000, terms, false)).toBe(1000);
  });

  it('historical 17% net lease converts at its own rate', () => {
    const terms = leaseDisplayTerms({ include_vat: true, vat_rate: 17, monthly_rent: 1000, monthly_rent_amount_basis: 'net' });
    expect(displayRentAmount(1000, terms, true)).toBe(1170);
  });

  it('unknown basis with a rent that merely differs from the unit rent stays uncertain (shown as stored)', () => {
    const lease = { include_vat: true, vat_rate: 18, monthly_rent: 4200, monthly_rent_amount_basis: 'unknown' as const };
    expect(inferRentAmountBasis(4200, lease, 4500)).toBe('uncertain');
    const terms = leaseDisplayTerms(lease, 4500);
    expect(displayRentAmount(4200, terms, true)).toBe(4200);
    expect(displayRentAmount(4200, terms, false)).toBe(4200);
    expect(rentAmountCaption(terms, true)).toMatch(/יש לאמת/);
  });

  it('unknown basis keeps strong evidence: unit = rent + VAT → net; rent = unit → gross', () => {
    const lease = { include_vat: true, vat_rate: 18, monthly_rent_amount_basis: 'unknown' as const };
    expect(inferRentAmountBasis(1000, lease, 1180)).toBe('net');
    expect(inferRentAmountBasis(4500, lease, 4500)).toBe('gross');
  });
});