import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { buildCommercialRentBreakdown } from './commercialRentBreakdown';

describe('commercialRentBreakdown', () => {
  it('labels inferred monthly rent separately from final total', () => {
    const text = `הסכם שכירות
תחילת השכירות: 01/07/2021
סיום השכירות: 30/06/2026
- 190 מ"ר נטו
יעמדו על 22 ₪ למ"ר
בתוספת 7% שטחים משותפים`;
    const extraction = parseLeaseTextToExtraction({ fileName: 'generic.pdf', text, pageCount: 1 });
    const rows = buildCommercialRentBreakdown(extraction);
    const monthly = rows.find((r) => r.label.includes('מחושב'));
    expect(monthly?.source).toBe('inferred');
    const finalRow = rows.find((r) => r.label.includes('סופי'));
    expect(finalRow?.source).toBe('missing');
  });

  it('does not treat parcel block numbers as price tiers', () => {
    const text = `--- עמוד 1 ---
גוש 19159 חלקה 8
דמי שכירות 22 ₪ למ"ר
שטח נטו 190 מ"ר`;
    const extraction = parseLeaseTextToExtraction({ fileName: 'generic.pdf', text, pageCount: 1 });
    const tiers = buildCommercialRentBreakdown(extraction).find((r) => r.label.includes('מדרגות'));
    expect(tiers?.value ?? '').not.toMatch(/19159/);
    const parcel = buildCommercialRentBreakdown(extraction).find((r) => r.label.includes('גוש'));
    expect(parcel?.value).toMatch(/19159/);
  });
});