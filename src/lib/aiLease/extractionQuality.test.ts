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
});