import { describe, expect, it } from 'vitest';
import { mergeExtractionsFieldLevel } from './fieldLevelMerge';
import { mergeExtractionAfterReparse } from './extractionMerge';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { correctExtractedField } from './correctExtractedField';

const parse = (text: string) => parseLeaseTextToExtraction({ fileName: 'a.pdf', text, pageCount: 1 });

const RICH = 'תחילת השכירות 01/07/2021\nדמי שכירות 5000 ש"ח\nשטח המושכר 190 מ"ר';
const POOR = 'תחילת השכירות 01/07/2021';

describe('mergeExtractionsFieldLevel', () => {
  it('never erases a value the new pass missed and routes it to review', () => {
    const { extraction, tally } = mergeExtractionsFieldLevel(parse(RICH), parse(POOR), 'rescan');
    expect(extraction.fields.monthly_rent?.value).toBe(5000);
    expect(extraction.fields.monthly_rent?.retained_from).toBe('prior_scan');
    expect(extraction.fields.monthly_rent?.confidence).toBeLessThan(0.62);
    expect(tally.retainedFromPrior).toBeGreaterThan(0);
  });

  it('keeps disagreeing values as a conflict instead of silently replacing', () => {
    const { extraction, conflicts } = mergeExtractionsFieldLevel(
      parse(RICH),
      parse(RICH.replace('5000', '7000')),
      'rescan',
    );
    const rent = extraction.fields.monthly_rent!;
    expect(conflicts.some((c) => c.key === 'monthly_rent')).toBe(true);
    expect(rent.confidence).toBeLessThanOrEqual(0.5);
    expect(rent.alternate_values?.length).toBe(1);
    expect(extraction.document_meta.field_conflicts?.length).toBeGreaterThan(0);
  });

  it('adds values only the new pass found', () => {
    const { extraction, tally } = mergeExtractionsFieldLevel(parse(POOR), parse(RICH), 'rescan');
    expect(extraction.fields.monthly_rent?.value).toBe(5000);
    expect(tally.freshNew).toBeGreaterThan(0);
  });

  it('prefers the read that found a valid company number for the tenant', () => {
    const prior = parse(RICH);
    prior.tenant_hint = { ...prior.tenant_hint, display_name: 'ישראל ישראלי', company_number: undefined };
    const fresh = parse(RICH);
    fresh.tenant_hint = { ...fresh.tenant_hint, display_name: 'חברה לדוגמה בע״מ', company_number: '516136066' };
    const { extraction } = mergeExtractionsFieldLevel(prior, fresh, 'rescan');
    expect(extraction.tenant_hint.display_name).toBe('חברה לדוגמה בע״מ');
    expect(extraction.tenant_hint.company_number).toBe('516136066');
  });

  it('keeps a manual correction over any new value', () => {
    const manual = correctExtractedField(parse(RICH), 'monthly_rent', '4180');
    const { extraction } = mergeExtractionsFieldLevel(manual, parse(RICH.replace('5000', '9999')), 'rescan');
    expect(extraction.fields.monthly_rent?.value).toBe(4180);
  });
});

describe('mergeExtractionAfterReparse (pipeline upgrade)', () => {
  it('does not drop fields the new parser version misses', () => {
    const merged = mergeExtractionAfterReparse(parse(RICH), parse(POOR));
    expect(merged.fields.monthly_rent?.value).toBe(5000);
    expect(merged.fields.monthly_rent?.retained_from).toBe('prior_parse');
  });
});
