import { describe, expect, it } from 'vitest';
import { EXTRACTION_CORPUS } from './extractionCorpus';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { buildLeaseImportReviewRows } from './leaseImportReviewModel';
import { buildWorkbenchRows, computeWorkbenchStats, rowVisibleInMode } from './leaseImportWorkbenchModel';

const amertek = EXTRACTION_CORPUS.find((c) => c.id === 'commercial-per-sqm');
if (!amertek) throw new Error('missing amertek corpus');

describe('lease import UX metrics (amertek corpus)', () => {
  it('reduces visible empty optional fields in focus mode vs legacy row list', () => {
    const extraction = parseLeaseTextToExtraction({
      text: amertek.text,
      fileName: 'amertek.pdf',
      pageCount: 12,
    });
    const legacyRows = buildLeaseImportReviewRows({ extraction });
    const wbRows = buildWorkbenchRows({ extraction });
    const stats = computeWorkbenchStats(wbRows, 'focus');

    const legacyEmptyOptional = legacyRows.filter((r) => !r.critical && (r.documentValue === '—' || !r.documentValue)).length;
    const visibleInFocus = wbRows.filter((r) => rowVisibleInMode(r, 'focus'));
    const visibleOptionalEmpty = visibleInFocus.filter((r) => r.tier === 'D' && r.empty).length;

    expect(visibleOptionalEmpty).toBe(0);
    expect(stats.optionalEmptyHidden).toBeGreaterThan(0);
    expect(legacyEmptyOptional).toBeGreaterThan(stats.optionalEmptyHidden);
    expect(extraction.tenant_hint.display_name).toContain('אמרטק');
    expect(extraction.tenant_hint.company_number).toBe('516136066');
  });
});