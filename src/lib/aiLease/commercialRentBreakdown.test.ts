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
});