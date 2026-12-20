import { describe, expect, it } from 'vitest';
import { runLeaseDocumentIntelligence } from './documentIntelligence';
import { runExtractionDiagnostic } from './extractionDiagnostic';
import { COMMERCIAL_HEBREW_LEASE_SNIPPET } from './fixtures/commercialHebrewLeaseSnippet';

describe('commercial Hebrew lease parse (synthetic)', () => {
  it('extracts company, areas, rent, gush, VAT and dates from readable text', () => {
    const { extraction, quality } = runLeaseDocumentIntelligence({
      fileName: 'commercial-sample.pdf',
      text: COMMERCIAL_HEBREW_LEASE_SNIPPET,
      pageCount: 3,
    });
    expect(quality.failureLayer).not.toBe('ocr');
    expect(extraction.tenant_hint.display_name).toMatch(/שוכרת לדוגמה/);
    expect(extraction.tenant_hint.company_number).toBe('516136066');
    expect(extraction.tenant_hint.contact_name).toMatch(/רונית/);
    expect(extraction.tenant_hint.display_name).not.toBe(extraction.tenant_hint.contact_name);
    expect(extraction.fields.net_area_sqm?.value).toBe(190);
    expect(extraction.fields.rent_per_sqm?.value).toBe(22);
    expect(extraction.fields.cadastral_gush?.value).toBe('19159');
    expect(extraction.fields.start_date?.value).toBe('2021-07-01');
    expect(extraction.fields.vat_display?.value).toMatch(/מע.?מ/);
  });

  it('diagnostic flags parser not OCR when text is rich', () => {
    const diag = runExtractionDiagnostic({
      fileName: 'commercial-sample.pdf',
      text: COMMERCIAL_HEBREW_LEASE_SNIPPET,
      pageCount: 3,
    });
    expect(diag.signals.signalScore).toBeGreaterThanOrEqual(6);
    expect(diag.likelyBottleneck).not.toBe('ocr');
    expect(diag.rows.filter((r) => r.inRawText && !r.inExtraction).length).toBeLessThanOrEqual(1);
  });
});