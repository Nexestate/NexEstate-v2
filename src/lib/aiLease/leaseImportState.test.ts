import { describe, expect, it } from 'vitest';
import {
  canEnterImportStep,
  findImportDuplicate,
  reconcileLeaseImportItem,
} from './leaseImportState';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';

function item(patch: Partial<AiLeaseQueueItem> = {}): AiLeaseQueueItem {
  return {
    id: 'q-1',
    uploadFileName: 'הסכם.pdf',
    uploadedAt: 1,
    status: 'ready',
    progress: 100,
    versionMeta: { document_role: 'primary', revision: 1, label: 'primary' },
    documentKind: 'pdf',
    processingProviderId: 'local',
    ...patch,
  };
}

describe('reconcileLeaseImportItem', () => {
  it('does not label an empty scan as ready for review', () => {
    const extraction = parseLeaseTextToExtraction({ fileName: 'x.pdf', text: '--- עמוד 1 ---\n', pageCount: 1 });
    const reconciled = reconcileLeaseImportItem(item({ extraction, storageStatus: 'failed' }), {
      fileAvailable: true,
    });
    expect(reconciled.displayState).toBe('insufficient_details');
    expect(reconciled.labelHe).not.toBe('מוכן לבדיקה');
    expect(reconciled.canReview).toBe(false);
    expect(reconciled.maxStep).toBe(2);
    expect(canEnterImportStep(3, reconciled).ok).toBe(false);
  });

  it('allows review for commercial rent-per-sqm when text exists', () => {
    const documentText =
      '--- עמוד 1 ---\nהשוכר: אמרטק אלקטרוניקה בע״מ ח.פ. 516136066\nתחילת השכירות: 01/07/2021\nסיום השכירות: 30/06/2026\nדמי שכירות למ"ר: 22\nשטח נטו: 190';
    const extraction = parseLeaseTextToExtraction({
      fileName: 'commercial.pdf',
      text: documentText,
      pageCount: 12,
    });
    const reconciled = reconcileLeaseImportItem(item({ extraction, documentText, pageCount: 12 }), {
      fileAvailable: true,
    });
    expect(reconciled.canReview).toBe(true);
    expect(reconciled.displayState).not.toBe('insufficient_details');
  });

  it('allows review only when usable fields exist', () => {
    const extraction = parseLeaseTextToExtraction({
      fileName: 'lease.pdf',
      text: 'השוכר: דני כהן\nתחילת השכירות: 01/03/2026\nסיום השכירות: 28/02/2027\nדמי שכירות: 8,500',
      pageCount: 1,
    });
    const reconciled = reconcileLeaseImportItem(item({ extraction }), { fileAvailable: true });
    expect(reconciled.canReview).toBe(true);
    expect(['ממתין לבדיקת המשתמש', 'זוהו פרטים חלקיים']).toContain(reconciled.labelHe);
    expect(canEnterImportStep(3, reconciled).ok).toBe(true);
    expect(canEnterImportStep(4, reconciled).ok).toBe(false);
  });

  it('asks to reattach a missing original without wiping the draft', () => {
    const reconciled = reconcileLeaseImportItem(item({ status: 'error', errorMessage: 'קובץ חסר' }), {
      fileAvailable: false,
    });
    expect(reconciled.fileMissing).toBe(true);
    expect(reconciled.recoveryHe).toContain('צרפו');
  });

  it('matches duplicates by checksum, including a previously failed save', () => {
    const existing = item({ contentHash: 'abc', storageStatus: 'failed', status: 'ready' });
    expect(findImportDuplicate([existing], { contentHash: 'abc' })?.id).toBe('q-1');
    expect(findImportDuplicate([existing], { contentHash: 'zzz' })).toBeUndefined();
  });
});
