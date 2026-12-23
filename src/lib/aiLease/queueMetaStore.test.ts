import { describe, expect, it } from 'vitest';
import { sanitizeRestoredQueueItem } from './queueMetaStore';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';

function baseItem(patch: Partial<AiLeaseQueueItem> = {}): AiLeaseQueueItem {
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

describe('sanitizeRestoredQueueItem', () => {
  it('does not present a stale Invalid key as the latest save result', () => {
    const item = sanitizeRestoredQueueItem(
      baseItem({
        storagePath: 'user/imports/q-1/הסכם.pdf',
        storageStatus: 'failed',
        storageMessageHe: 'Invalid key: user/imports/q-1/הסכם.pdf',
      }),
    );
    expect(item.storagePath).toBeUndefined();
    expect(item.storageMessageHe).toBe('שמירת המסמך נכשלה. ניתן לנסות שוב.');
    expect(item.storageMessageHe).not.toContain('Invalid key');
    expect(item.storageFailureHistory).toContain('stale_local_storage_error');
  });

  it('hides technical PDF errors restored from a local draft', () => {
    const item = sanitizeRestoredQueueItem(
      baseItem({
        status: 'error',
        errorMessage: 'Invalid PDF structure.',
      }),
    );
    expect(item.errorMessage).toBe('לא ניתן לקרוא את קובץ ה-PDF. העלו קובץ תקין או סריקה ברורה.');
    expect(item.errorMessage).not.toContain('Invalid PDF');
  });

  it('hides technical identifiers restored from a local draft', () => {
    const item = sanitizeRestoredQueueItem(
      baseItem({
        status: 'error',
        errorMessage: 'permission denied 42501 for 2f1c8a10-4b2e-4c11-9d77-1234567890ab',
      }),
    );
    expect(item.errorMessage).toBe('לא ניתן לקרוא את המסמך. אפשר לנסות שוב או להמשיך ידנית.');
    expect(item.errorMessage).not.toMatch(/42501|2f1c8a10/);
  });

  it('keeps review decisions on a restored local draft', () => {
    const item = sanitizeRestoredQueueItem(
      baseItem({
        fieldReview: { monthly_rent: { status: 'confirmed', value: '18500', decidedAt: 1 } },
        reconcileDecisions: { monthly_rent: 'approved' },
      }),
    );
    expect(item.fieldReview?.monthly_rent?.status).toBe('confirmed');
    expect(item.reconcileDecisions?.monthly_rent).toBe('approved');
  });
});
