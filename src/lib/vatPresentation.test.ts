import { describe, expect, it } from 'vitest';
import { buildVatPresentation } from './vatPresentation';
import { formatVatRatePercentHe, normalizeVatRateToPercent } from './vatRates';

describe('vat rate normalization', () => {
  it('treats 18 and 0.18 as the same display rate', () => {
    expect(formatVatRatePercentHe(18)).toBe('18%');
    expect(formatVatRatePercentHe(0.18)).toBe('18%');
    expect(normalizeVatRateToPercent(17)).toBe(17);
    expect(normalizeVatRateToPercent(0.17)).toBe(17);
  });

  it('does not show 1800% for stored lease percent', () => {
    expect(formatVatRatePercentHe(18)).not.toContain('1800');
  });
});

describe('buildVatPresentation', () => {
  it('labels VAT added on top with 18% from fraction storage', () => {
    const p = buildVatPresentation({
      monthly_rent: { value: 1000, currency: 'ILS', source_page: 1, confidence: 0.8 },
      vat_rate: { value: 0.18, source_page: 1, confidence: 0.8 },
      include_vat: { value: false, source_page: 1, confidence: 0.8 },
      vat_display: { value: 'מע״מ בתוספת', source_page: 1, confidence: 0.8 },
    });
    expect(p.rateLabelHe).toBe('18%');
    expect(p.chargeMode).toBe('added_on_top');
    expect(p.rentGross).toBe(1180);
  });
});