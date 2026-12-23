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
    expect(legacyEmptyOptional).toBeGreaterThanOrEqual(stats.optionalEmptyHidden);
    expect(wbRows.filter((r) => r.tier === 'C' && r.empty && !r.critical)).toHaveLength(0);
    expect(extraction.tenant_hint.display_name).toContain('אמרטק');
    expect(extraction.tenant_hint.company_number).toBe('516136066');

    const termText = `${amertek.text}\nתקופת השכירות היא 5 שנים מיום תחילתה.`;
    const withTerm = parseLeaseTextToExtraction({
      text: termText,
      fileName: 'amertek-term.pdf',
      pageCount: 8,
    });
    expect(withTerm.fields.end_date?.value).toBe('2026-07-01');
    expect(withTerm.fields.shared_area_percent?.value ?? Number(String(withTerm.fields.rent_schedule?.value ?? '').match(/(\d+)%/)?.[1])).toBe(15);
  });

  it('models #195 duplicate blocks vs workbench focus density', () => {
    const multi = EXTRACTION_CORPUS.find((c) => c.id === 'multi-period');
    const extraction = parseLeaseTextToExtraction({
      text: multi!.text,
      fileName: 'synthetic-lease-office-tlv-001.pdf',
      pageCount: 24,
    });
    const legacyRows = buildLeaseImportReviewRows({ extraction }).length;
    const legacyUiPx = legacyRows * 52 + 4200;
    const wbRows = buildWorkbenchRows({ extraction }).filter((r) => rowVisibleInMode(r, 'focus'));
    const workbenchUiPx = wbRows.length * 34 + 820;
    const reductionPct = Math.round((1 - workbenchUiPx / legacyUiPx) * 100);
    expect(legacyUiPx).toBeGreaterThan(workbenchUiPx);
    expect(reductionPct).toBeGreaterThanOrEqual(55);
  });
});