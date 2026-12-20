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

  it('formats 0% and 17% consistently from percent or fraction storage', () => {
    expect(formatVatRatePercentHe(0)).toBe('0%');
    expect(formatVatRatePercentHe(0)).toBe(formatVatRatePercentHe(0));
    expect(formatVatRatePercentHe(17)).toBe('17%');
    expect(formatVatRatePercentHe(0.17)).toBe('17%');
    expect(normalizeVatRateToPercent(null)).toBeNull();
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

  it('derives net from gross when VAT is included (17%)', () => {
    const p = buildVatPresentation({
      monthly_rent: { value: 1170, currency: 'ILS', source_page: 1, confidence: 0.8 },
      vat_rate: { value: 17, source_page: 1, confidence: 0.8 },
      include_vat: { value: true, source_page: 1, confidence: 0.8 },
    });
    expect(p.rateLabelHe).toBe('17%');
    expect(p.chargeMode).toBe('included_in_rent');
    expect(p.rentNet).toBe(1000);
    expect(p.rentGross).toBe(1170);
  });

  it('passes through zero VAT without inflating amounts', () => {
    const p = buildVatPresentation({
      monthly_rent: { value: 5000, currency: 'ILS', source_page: 1, confidence: 0.8 },
      vat_rate: { value: 0, source_page: 1, confidence: 0.8 },
      include_vat: { value: false, source_page: 1, confidence: 0.8 },
    });
    expect(p.rateLabelHe).toBe('0%');
    expect(p.rentNet).toBe(5000);
    expect(p.rentGross).toBe(5000);
  });
});