import type { AiLeaseQueueItem } from './mockProcessingPipeline';

/** JSON stored with the uploaded document when storage succeeds. */
export function buildAiLeaseSessionPersistPayload(item: AiLeaseQueueItem) {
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
    savedAt: new Date().toISOString(),
  };
}