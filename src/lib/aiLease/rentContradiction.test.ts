import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { detectRentContradictions } from './rentContradiction';

describe('rent and VAT contradictions', () => {
  it('keeps an agreed amount and reports a rate-area mismatch', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'contradiction.pdf',
      text: `
דמי השכירות
תעריף של 25 ש"ח למ"ר + מע"מ על שטח ברוטו של כ־ 100 מ"ר.
על אף האמור, יעמדו דמי השכירות על סך של 2,000 ש"ח לחודש + מע"מ.
`,
      pageCount: 1,
    });
    expect(extracted.fields.monthly_rent?.value).toBe(2000);
    expect(extracted.fields.include_vat?.value).toBe(false);
    const contradictions = detectRentContradictions(extracted.fields);
    expect(contradictions.some((row) => row.kind === 'rate_area_vs_agreed')).toBe(true);
    expect(extracted.fields.monthly_rent?.value).toBe(2000);
  });

  it('reads VAT included next to the rent even if another clause mentions VAT by law', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'vat-included.pdf',
      text: `
דמי השכירות הם 3,100 ש"ח לחודש כולל מע"מ.
תשלומים אחרים ישאו מע"מ כדין.
`,
      pageCount: 1,
    });
    expect(extracted.fields.monthly_rent?.value).toBe(3100);
    expect(extracted.fields.include_vat?.value).toBe(true);
  });
});
