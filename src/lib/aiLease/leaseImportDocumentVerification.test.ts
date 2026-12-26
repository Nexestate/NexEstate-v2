import { describe, expect, it } from 'vitest';
import { buildReviewGate } from './leaseImportReviewGate';
import { buildLeaseImportReviewRows } from './leaseImportReviewModel';
import { isDocumentImplicitlyVerified, leaseDatesCoherent } from './leaseImportDocumentVerification';
import type { AiLeaseExtraction } from './types';

const CONTRACT = `--- עמוד 1 ---
הסכם שנערך בשנת 2026
--- עמוד 2 ---
סעיף 3.1 תחילת השכירות
תקופת השכירות תחל ביום 01.02.2027 ותסתיים ביום 31.01.2029 לתקופה של 2 שנים.
`;

function extraction(overrides?: Partial<AiLeaseExtraction['fields']>): AiLeaseExtraction {
  return {
    synthetic: true,
    fixture_id: 'test',
    document_meta: {
      title: 'test',
      language: 'he',
      page_count: 2,
      stand_in_file: 'test.pdf',
      extraction_pipeline_version: 1,
    },
    tenant_hint: { display_name: 'שוכר בע״מ', company_name: 'שוכר בע״מ' },
    fields: {
      start_date: {
        value: '2027-02-01',
        source_page: 2,
        confidence: 0.58,
        source_snippet: 'סעיף 3.1 תחילת השכירות תחל ביום 01.02.2027',
        source_clause: '3.1',
      },
      end_date: {
        value: '2029-01-31',
        source_page: 2,
        confidence: 0.62,
        source_snippet: 'ותסתיים ביום 31.01.2029 לתקופה של 2 שנים',
      },
      monthly_rent: { value: 2000, currency: 'ILS', source_page: 2, confidence: 0.95 },
      annual_rent: { value: 24000, currency: 'ILS', source_page: 2, confidence: 0.9 },
      ...overrides,
    },
  };
}

describe('leaseImportDocumentVerification', () => {
  it('accepts anchored start date with coherent end/term despite low raw confidence', () => {
    const ex = extraction();
    expect(leaseDatesCoherent(ex, CONTRACT)).toBe(true);
    const rows = buildLeaseImportReviewRows({ extraction: ex, documentText: CONTRACT });
    const start = rows.find((r) => r.key === 'start_date')!;
    expect(start.needsReview).toBe(false);
    expect(isDocumentImplicitlyVerified(ex, start, CONTRACT)).toBe(true);
    const gate = buildReviewGate({
      rows: rows.map((r) => ({ ...r, tier: 'A', displayValue: r.documentValue, hasDocumentValue: true, empty: false, catalogSystemValue: null })),
      review: {},
      extraction: ex,
      documentText: CONTRACT,
    });
    expect(gate.blockers.some((b) => b.key === 'start_date')).toBe(false);
    expect(gate.approvedKeys).toContain('start_date');
  });

  it('still blocks on alternate date readings', () => {
    const ex = extraction({
      start_date: {
        value: '2027-02-01',
        source_page: 2,
        confidence: 0.58,
        source_snippet: 'סעיף 3.1',
        alternate_values: ['2027-03-01'],
      },
    });
    const rows = buildLeaseImportReviewRows({ extraction: ex, documentText: CONTRACT });
    const start = rows.find((r) => r.key === 'start_date')!;
    expect(start.needsReview).toBe(true);
    expect(isDocumentImplicitlyVerified(ex, start, CONTRACT)).toBe(false);
  });
});