import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { correctExtractedField } from './correctExtractedField';

describe('correctExtractedField', () => {
  it('raises confidence and keeps the correction local', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'דמי שכירות: 1000',
      pageCount: 1,
    });
    const next = correctExtractedField(extracted, 'monthly_rent', '1250');
    expect(next.fields.monthly_rent?.value).toBe(1250);
    expect(next.fields.monthly_rent?.confidence).toBe(1);
    expect(next.fields.monthly_rent?.source_snippet).toBe('תיקון ידני');
    expect(next.fields.monthly_rent?.original_value).toBe(1000);
    expect(next.fields.monthly_rent?.approved_value).toBe(1250);
    expect(next.fields.monthly_rent?.value_kind).toBe('corrected');
  });
});
