import { describe, expect, it } from 'vitest';
import { ledgerChargeDisplayAmount, ledgerChargeVatCaption } from './ledgerDisplay';

describe('ledgerChargeDisplayAmount', () => {
  it('keeps stored amount when VAT does not apply', () => {
    expect(
      ledgerChargeDisplayAmount(
        { amount: 5000, vat_applicable: false, vat_rate: 18, amount_basis: 'net' },
        true,
      ),
    ).toBe(5000);
  });

  it('converts net charges to gross for the default including-VAT view', () => {
    expect(
      ledgerChargeDisplayAmount(
        { amount: 1000, vat_applicable: true, vat_rate: 18, amount_basis: 'net' },
        true,
      ),
    ).toBe(1180);
  });

  it('converts gross charges to net when the toggle is off', () => {
    expect(
      ledgerChargeDisplayAmount(
        { amount: 1180, vat_applicable: true, vat_rate: 18, amount_basis: 'gross' },
        false,
      ),
    ).toBe(1000);
  });

  it('does not invent a VAT rate when the stored rate is missing', () => {
    expect(
      ledgerChargeDisplayAmount(
        { amount: 1000, vat_applicable: true, vat_rate: null, amount_basis: 'net' },
        true,
      ),
    ).toBe(1000);
    expect(
      ledgerChargeVatCaption(
        { amount: 1000, vat_applicable: true, vat_rate: null, amount_basis: 'net' },
        true,
      ),
    ).toBeNull();
  });
});
