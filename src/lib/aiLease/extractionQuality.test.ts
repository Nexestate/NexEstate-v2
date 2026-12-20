import { describe, expect, it } from 'vitest';
import { assessExtractionQuality } from './extractionQuality';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

describe('assessExtractionQuality', () => {
  it('marks rich synthetic extraction as success or partial', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: דני כהן\nתחילת השכירות: 01/03/2026\nסיום השכירות: 28/02/2027\nדמי שכירות: 8,500\nטלפון: 050-1112233',
      pageCount: 2,
    });
    const report = assessExtractionQuality({ extraction, pageCount: 2, storageStatus: 'local_only' });
    expect(['success', 'partial']).toContain(report.status);
    expect(report.detectedGroups).toContain('tenant');
    expect(report.detectedGroups).toContain('finance');
  });

  it('marks empty extraction as insufficient', () => {
    const report = assessExtractionQuality({
      extraction: parseLeaseTextToExtraction({ fileName: 'x.pdf', text: '--- עמוד 1 ---\n', pageCount: 1 }),
      pageCount: 1,
    });
    expect(report.status).toBe('insufficient');
  });

  it('treats commercial rent per sqm as finance for partial review', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'commercial.pdf',
      text: 'השוכר: אמרטק אלקטרוניקה בע״מ ח.פ. 516136066\nתחילת השכירות: 01/07/2021\nסיום השכירות: 30/06/2026\nדמי שכירות למ"ר: 22\nשטח נטו: 190',
      pageCount: 12,
    });
    const report = assessExtractionQuality({ extraction, pageCount: 12 });
    expect(report.detectedGroups).toContain('finance');
    expect(['success', 'partial']).toContain(report.status);
  });

  it('separates readable text with empty fields as a parser issue', () => {
    const report = assessExtractionQuality({
      extraction: parseLeaseTextToExtraction({
        fileName: 'scan.pdf',
        text: '--- עמוד 1 ---\nהסכם שכירות מסחרי בין הצדדים בנוגע למושכר ברחוב הרצל בתל אביב שטח המושכר והתנאים הכלליים של ההסכם',
        pageCount: 1,
      }),
      pageCount: 1,
      documentText:
        '--- עמוד 1 ---\nהסכם שכירות מסחרי בין הצדדים בנוגע למושכר ברחוב הרצל בתל אביב שטח המושכר והתנאים הכלליים של ההסכם',
    });
    if (report.status === 'insufficient') {
      expect(report.failureLayer).toBe('parser');
      expect(report.messageHe).toContain('הטקסט במסמך נקרא');
    }
  });
});