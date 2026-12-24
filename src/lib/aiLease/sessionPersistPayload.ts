import type { AiLeaseQueueItem } from './mockProcessingPipeline';

export type AiLeaseSessionPersistPayload = {
  queueItemId: string;
  fileName: string;
  storagePath?: string;
  extraction?: AiLeaseQueueItem['extraction'];
  match?: AiLeaseQueueItem['match'];
  matchOverrides?: AiLeaseQueueItem['matchOverrides'];
  reconcile?: AiLeaseQueueItem['reconcile'];
  reconcileDecisions?: AiLeaseQueueItem['reconcileDecisions'];
  fieldReview?: AiLeaseQueueItem['fieldReview'];
  wizardStep?: AiLeaseQueueItem['wizardStep'];
  importOperationKind?: AiLeaseQueueItem['importOperationKind'];
  appliedPlanSignature?: string;
  versionMeta: AiLeaseQueueItem['versionMeta'];
  status: AiLeaseQueueItem['status'];
  documentKind?: AiLeaseQueueItem['documentKind'];
  contentHash?: string;
  documentText?: string;
  reviewReached?: boolean;
  approvedContactFields?: string[];
  extendedFieldDecisions?: AiLeaseQueueItem['extendedFieldDecisions'];
  revision: number;
  savedAt: string;
};

/** JSON stored with the uploaded document when storage succeeds. */
export function buildAiLeaseSessionPersistPayload(
  item: AiLeaseQueueItem,
  options?: { revision?: number; savedAt?: string },
): AiLeaseSessionPersistPayload {
  const revision = options?.revision ?? (item.sessionRevision ?? 0) + 1;
  return {
    queueItemId: item.id,
    fileName: item.uploadFileName,
    storagePath: item.storagePath,
    extraction: item.extraction,
    match: item.match,
    matchOverrides: item.matchOverrides,
    reconcile: item.reconcile,
    reconcileDecisions: item.reconcileDecisions,
    fieldReview: item.fieldReview,
    wizardStep: item.wizardStep,
    importOperationKind: item.importOperationKind,
    appliedPlanSignature: item.appliedPlanSignature,
    versionMeta: item.versionMeta,
    status: item.status,
    documentKind: item.documentKind,
    contentHash: item.contentHash,
    documentText: item.documentText,
    reviewReached: item.reviewReached,
    approvedContactFields: item.approvedContactFields,
    extendedFieldDecisions: item.extendedFieldDecisions,
    revision,
    savedAt: options?.savedAt ?? new Date().toISOString(),
  };
}
