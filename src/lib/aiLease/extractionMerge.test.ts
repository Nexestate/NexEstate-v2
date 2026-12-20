import { describe, expect, it } from 'vitest';
import { mergeExtractionAfterReparse } from './extractionMerge';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { correctExtractedField } from './correctExtractedField';

describe('mergeExtractionAfterReparse', () => {
  it('keeps manually corrected fields after re-parse', () => {
    const text = 'תחילת השכירות 01/07/2021\nדמי שכירות 5000 ש"ח';
    const first = parseLeaseTextToExtraction({ fileName: 'a.pdf', text, pageCount: 1 });
    const manual = correctExtractedField(first, 'monthly_rent', '4180');
    const second = parseLeaseTextToExtraction({
      fileName: 'a.pdf',
      text: text.replace('5000', '9999'),
      pageCount: 1,
    });
    const merged = mergeExtractionAfterReparse(manual, second);
    expect(merged.fields.monthly_rent?.value).toBe(4180);
    expect(merged.fields.monthly_rent?.value_kind).toBe('corrected');
  });
});