import { describe, expect, it } from 'vitest';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import {
  applyChosenSessionDraft,
  mergeLocalAndServerDraft,
  parseAiLeaseSessionPayload,
  queueItemFromSessionPayload,
} from './sessionDraftRestore';
import { buildAiLeaseSessionPersistPayload } from './sessionPersistPayload';

function localItem(overrides: Partial<AiLeaseQueueItem> = {}): AiLeaseQueueItem {
  return {
    id: 'q-1',
    uploadFileName: 'lease.pdf',
    uploadedAt: Date.parse('2026-12-23T10:00:00.000Z'),
    status: 'ready',
    progress: 100,
    versionMeta: { document_role: 'primary', revision: 1, label: 'מסמך ראשי' },
    documentKind: 'pdf',
    processingProviderId: 'local',
    wizardStep: 2,
    sessionRevision: 2,
    sessionSavedAt: '2026-12-23T12:00:00.000Z',
    extraction: { fields: { monthly_rent: { value: 5000 } } } as AiLeaseQueueItem['extraction'],
    ...overrides,
  };
}

describe('session draft restore', () => {
  it('restores a server draft when the device has no local copy', () => {
    const payload = parseAiLeaseSessionPayload({
      queueItemId: 'q-1',
      fileName: 'lease.pdf',
      revision: 3,
      savedAt: '2026-12-23T13:00:00.000Z',
      wizardStep: 3,
      extraction: { fields: { monthly_rent: { value: 5100 } } },
    });
    expect(payload).not.toBeNull();
    const merged = mergeLocalAndServerDraft(null, payload);
    expect(merged?.choice).toBe('server');
    expect(merged?.item.wizardStep).toBe(3);
    expect(queueItemFromSessionPayload(payload!).sessionRestoreSource).toBe('server');
  });

  it('keeps a newer local draft and does not let an older server copy overwrite it', () => {
    const local = localItem({ sessionRevision: 4, sessionSavedAt: '2026-12-23T14:00:00.000Z' });
    const server = buildAiLeaseSessionPersistPayload(
      localItem({
        sessionRevision: 2,
        wizardStep: 1,
        extraction: { fields: { monthly_rent: { value: 1000 } } } as AiLeaseQueueItem['extraction'],
      }),
      { revision: 2, savedAt: '2026-12-23T11:00:00.000Z' },
    );
    const merged = mergeLocalAndServerDraft(local, server);
    expect(merged?.choice).toBe('local');
    expect(merged?.item.sessionRevision).toBe(4);
    expect(merged?.item.wizardStep).toBe(2);
  });

  it('flags a conflict when both copies share a timestamp but differ', () => {
    const local = localItem({
      sessionRevision: 3,
      sessionSavedAt: '2026-12-23T12:00:00.000Z',
      wizardStep: 3,
    });
    const server = buildAiLeaseSessionPersistPayload(localItem({ wizardStep: 2 }), {
      revision: 3,
      savedAt: '2026-12-23T12:00:00.000Z',
    });
    const merged = mergeLocalAndServerDraft(local, server);
    expect(merged?.choice).toBe('conflict');
    expect(merged?.item.sessionConflict).toBe(true);
    const chosen = applyChosenSessionDraft(merged!.item, server, 'server');
    expect(chosen.wizardStep).toBe(2);
    expect(chosen.sessionConflict).toBe(false);
  });
});
