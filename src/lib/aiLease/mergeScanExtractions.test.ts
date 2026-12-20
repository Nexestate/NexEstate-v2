import { describe, expect, it } from 'vitest';
import { mergeDocumentTexts, mergeScanExtractions } from './mergeScanExtractions';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('mergeScanExtractions', () => {
  it('retains prior company when rescan loses tenant fields', () => {
    const priorText =
      'השוכר: חברת אמרטק בע"מ ח.פ. 512345678\nשטח נטו 190 מ"ר\nמע״מ בתוספת\nגוש 19159\nדמי שכירות 100 ש"ח למ"ר';
    const weakText = 'גוש 19158\nמורשה חתימה: ישראל ישראלי';
    const prior = parseLeaseTextToExtraction({ text: priorText, fileName: 'a.pdf', pageCount: 5 });
    const fresh = parseLeaseTextToExtraction({ text: weakText, fileName: 'a.pdf', pageCount: 5 });
    const { extraction, summary } = mergeScanExtractions(prior, fresh);
    expect(extraction.tenant_hint.company_name || extraction.tenant_hint.display_name).toMatch(/אמרטק|בע/);
    expect(summary.retainedFromPrior).toBeGreaterThan(0);
    expect(extraction.fields.net_area_sqm?.value ?? prior.fields.net_area_sqm?.value).toBe(190);
  });

  it('keeps longer per-page OCR text', () => {
    const a = '--- עמוד 1 ---\nקצר\n\n--- עמוד 2 ---\nטקסט ארוך יותר בעמוד שני';
    const b = '--- עמוד 1 ---\nטקסט ארוך בעמוד ראשון\n\n--- עמוד 2 ---\nx';
    const merged = mergeDocumentTexts(a, b);
    expect(merged).toContain('טקסט ארוך בעמוד ראשון');
    expect(merged).toContain('טקסט ארוך יותר בעמוד שני');
  });
});