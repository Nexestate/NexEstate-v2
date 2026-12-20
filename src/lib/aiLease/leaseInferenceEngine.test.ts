import { describe, expect, it } from 'vitest';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { buildLeaseInferences } from './leaseInferenceEngine';
import { EXTRACTION_CORPUS } from './extractionCorpus';

describe('leaseInferenceEngine', () => {
  it('computes monthly rent from per sqm and net area with approval flag', () => {
    const text = EXTRACTION_CORPUS.find((c) => c.id === 'commercial-per-sqm')!.text;
    const extraction = parseLeaseTextToExtraction({ text, fileName: 't.pdf', pageCount: 4 });
    const lines = buildLeaseInferences(extraction);
    const monthly = lines.find((l) => l.id === 'monthly_from_sqm' || l.id === 'monthly_explicit');
    expect(monthly).toBeTruthy();
    if (monthly!.id === 'monthly_from_sqm') {
      expect(monthly!.explicitInContract).toBe(false);
      expect(monthly!.requiresUserApproval).toBe(true);
    }
  });

  it('includes VAT line without double percent scaling', () => {
    const extraction = parseLeaseTextToExtraction({
      text: 'דמי שכירות 10000\nמע״מ בתוספת\nמע״מ: 18%\nתחילת השכירות: 01/01/2025',
      fileName: 'v.pdf',
      pageCount: 1,
    });
    const vatLine = buildLeaseInferences(extraction).find((l) => l.id === 'vat_summary');
    expect(vatLine?.inputs.some((i) => i.value === '18%')).toBe(true);
  });
});