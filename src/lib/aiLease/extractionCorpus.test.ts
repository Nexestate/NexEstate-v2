import { describe, expect, it } from 'vitest';
import { EXTRACTION_CORPUS, runExtractionCorpus } from './extractionCorpus';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('extraction corpus', () => {
  it('scores labeled synthetic commercial texts without treating the unlabeled scan as success', () => {
    const scores = runExtractionCorpus();
    const native = scores.find((row) => row.id === 'native-he');
    const faded = scores.find((row) => row.id === 'faded-ocr-labels');
    const garbled = scores.find((row) => row.id === 'garbled-unlabeled');
    expect(native?.wrong).toBe(0);
    expect(native?.detected).toBeGreaterThanOrEqual(10);
    expect(faded?.partyHit).toBe(true);
    expect(faded?.missing).toBeLessThan(4);
    expect(garbled?.partyHit).toBe(false);
    expect(scores.find((row) => row.id === 'table-like')?.partyHit).toBe(true);
    expect(EXTRACTION_CORPUS.length).toBeGreaterThanOrEqual(10);
  });

  it('does not invent a tenant from stamp noise alone', () => {
    const extracted = parseLeaseTextToExtraction({
      fileName: 'noise.pdf',
      text: 'חותמת נתקבל\nחותמת בנק\nשטח כ 80',
      pageCount: 1,
    });
    expect(extracted.tenant_hint.display_name).toBe('לא זוהה שם שוכר');
    expect(extracted.fields.monthly_rent?.value).toBeNull();
  });
});
