import { describe, expect, it } from 'vitest';
import { reconcileLeaseImportItem } from './leaseImportState';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';

function item(partial: Partial<AiLeaseQueueItem>): AiLeaseQueueItem {
  return {
    id: 'q-1',
    uploadFileName: 'a.pdf',
    uploadedAt: Date.now(),
    status: 'ready',
    progress: 100,
    versionMeta: { role: 'primary', version_number: 1, label_he: 'ראשי' },
    documentKind: 'pdf',
    processingProviderId: 'local',
    extraction: {
      tenant_hint: { display_name: 'לא זוהה שם שוכר' },
      fields: {},
      document_meta: { page_count: 1 },
    },
    ...partial,
  } as AiLeaseQueueItem;
}

describe('reconcileLeaseImportItem during scan', () => {
  it('blocks review while processing even if stale extraction exists', () => {
    const r = reconcileLeaseImportItem(item({ status: 'processing' }), { fileAvailable: true });
    expect(r.canReview).toBe(false);
    expect(r.maxStep).toBeLessThanOrEqual(2);
  });
});