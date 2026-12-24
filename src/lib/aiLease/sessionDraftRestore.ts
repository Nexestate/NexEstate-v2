import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import type { AiLeaseSessionPersistPayload } from './sessionPersistPayload';

export type SessionDraftChoice = 'local' | 'server' | 'conflict';

export type SessionDraftMergeResult = {
  item: AiLeaseQueueItem;
  choice: SessionDraftChoice;
  messageHe: string;
};

function asTime(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function fingerprint(item: {
  extraction?: unknown;
  matchOverrides?: unknown;
  fieldReview?: unknown;
  reconcileDecisions?: unknown;
  wizardStep?: unknown;
  importOperationKind?: unknown;
  appliedPlanSignature?: unknown;
}): string {
  return JSON.stringify({
    extraction: item.extraction ?? null,
    matchOverrides: item.matchOverrides ?? null,
    fieldReview: item.fieldReview ?? null,
    reconcileDecisions: item.reconcileDecisions ?? null,
    wizardStep: item.wizardStep ?? null,
    importOperationKind: item.importOperationKind ?? null,
    appliedPlanSignature: item.appliedPlanSignature ?? null,
  });
}

export function parseAiLeaseSessionPayload(raw: unknown): AiLeaseSessionPersistPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.queueItemId !== 'string' || typeof row.fileName !== 'string') return null;
  return {
    queueItemId: row.queueItemId,
    fileName: row.fileName,
    storagePath: typeof row.storagePath === 'string' ? row.storagePath : undefined,
    extraction: (row.extraction as AiLeaseSessionPersistPayload['extraction']) ?? undefined,
    match: (row.match as AiLeaseSessionPersistPayload['match']) ?? undefined,
    matchOverrides: (row.matchOverrides as AiLeaseSessionPersistPayload['matchOverrides']) ?? undefined,
    reconcile: (row.reconcile as AiLeaseSessionPersistPayload['reconcile']) ?? undefined,
    reconcileDecisions:
      (row.reconcileDecisions as AiLeaseSessionPersistPayload['reconcileDecisions']) ?? undefined,
    fieldReview: (row.fieldReview as AiLeaseSessionPersistPayload['fieldReview']) ?? undefined,
    wizardStep: row.wizardStep === 2 || row.wizardStep === 3 || row.wizardStep === 4 ? row.wizardStep : 1,
    importOperationKind:
      (row.importOperationKind as AiLeaseSessionPersistPayload['importOperationKind']) ?? undefined,
    appliedPlanSignature: typeof row.appliedPlanSignature === 'string' ? row.appliedPlanSignature : undefined,
    versionMeta:
      (row.versionMeta as AiLeaseSessionPersistPayload['versionMeta']) ?? {
        document_role: 'primary',
        revision: 1,
        label: 'מסמך ראשי',
      },
    status:
      row.status === 'ready' || row.status === 'error' || row.status === 'queued' || row.status === 'duplicate_blocked'
        ? row.status
        : 'ready',
    documentKind: (row.documentKind as AiLeaseSessionPersistPayload['documentKind']) ?? undefined,
    contentHash: typeof row.contentHash === 'string' ? row.contentHash : undefined,
    documentText: typeof row.documentText === 'string' ? row.documentText : undefined,
    reviewReached: Boolean(row.reviewReached),
    approvedContactFields: Array.isArray(row.approvedContactFields)
      ? row.approvedContactFields.filter((value): value is string => typeof value === 'string')
      : undefined,
    extendedFieldDecisions:
      (row.extendedFieldDecisions as AiLeaseSessionPersistPayload['extendedFieldDecisions']) ?? undefined,
    revision: typeof row.revision === 'number' && Number.isFinite(row.revision) ? row.revision : 1,
    savedAt: typeof row.savedAt === 'string' ? row.savedAt : new Date(0).toISOString(),
  };
}

export function queueItemFromSessionPayload(payload: AiLeaseSessionPersistPayload): AiLeaseQueueItem {
  return {
    id: payload.queueItemId,
    uploadFileName: payload.fileName,
    uploadedAt: asTime(payload.savedAt) || Date.now(),
    status: payload.status === 'processing' ? 'queued' : payload.status,
    progress: payload.extraction ? 100 : 0,
    extraction: payload.extraction,
    documentText: payload.documentText,
    match: payload.match,
    matchOverrides: payload.matchOverrides,
    reconcile: payload.reconcile,
    reconcileDecisions: payload.reconcileDecisions,
    fieldReview: payload.fieldReview,
    wizardStep: payload.wizardStep,
    importOperationKind: payload.importOperationKind,
    appliedPlanSignature: payload.appliedPlanSignature,
    versionMeta: payload.versionMeta,
    documentKind: payload.documentKind ?? 'pdf',
    processingProviderId: 'session-restore',
    storagePath: payload.storagePath,
    storageStatus: payload.storagePath ? 'saved' : 'local_only',
    contentHash: payload.contentHash,
    reviewReached: payload.reviewReached,
    approvedContactFields: payload.approvedContactFields,
    extendedFieldDecisions: payload.extendedFieldDecisions,
    sessionRevision: payload.revision,
    sessionSavedAt: payload.savedAt,
    sessionRestoreSource: 'server',
  };
}

function applyServerDraft(local: AiLeaseQueueItem | null, server: AiLeaseSessionPersistPayload): AiLeaseQueueItem {
  const base = local ?? queueItemFromSessionPayload(server);
  return {
    ...base,
    extraction: server.extraction ?? base.extraction,
    match: server.match ?? base.match,
    matchOverrides: server.matchOverrides ?? base.matchOverrides,
    reconcile: server.reconcile ?? base.reconcile,
    reconcileDecisions: server.reconcileDecisions ?? base.reconcileDecisions,
    fieldReview: server.fieldReview ?? base.fieldReview,
    wizardStep: server.wizardStep ?? base.wizardStep,
    importOperationKind: server.importOperationKind ?? base.importOperationKind,
    appliedPlanSignature: server.appliedPlanSignature ?? base.appliedPlanSignature,
    documentText: server.documentText ?? base.documentText,
    reviewReached: server.reviewReached ?? base.reviewReached,
    approvedContactFields: server.approvedContactFields ?? base.approvedContactFields,
    extendedFieldDecisions: server.extendedFieldDecisions ?? base.extendedFieldDecisions,
    contentHash: server.contentHash ?? base.contentHash,
    storagePath: server.storagePath ?? base.storagePath,
    storageStatus: server.storagePath || base.storagePath ? 'saved' : base.storageStatus,
    sessionRevision: server.revision,
    sessionSavedAt: server.savedAt,
    sessionRestoreSource: 'server',
    sessionConflict: false,
  };
}

/**
 * Chooses the newer draft. An older server copy never overwrites a newer local draft.
 * Equal timestamps with different content stay a conflict until the user chooses.
 */
export function mergeLocalAndServerDraft(
  local: AiLeaseQueueItem | null,
  server: AiLeaseSessionPersistPayload | null,
): SessionDraftMergeResult | null {
  if (!local && !server) return null;
  if (!server && local) {
    return {
      item: { ...local, sessionRestoreSource: local.sessionRestoreSource ?? 'device' },
      choice: 'local',
      messageHe: 'הטיוטה נטענה מהמכשיר. אין עותק שרת לקריאה.',
    };
  }
  if (server && !local) {
    return {
      item: queueItemFromSessionPayload(server),
      choice: 'server',
      messageHe: 'הטיוטה שוחזרה מהשרת. אפשר להמשיך ממכשיר זה.',
    };
  }

  const localItem = local!;
  const serverPayload = server!;
  const localRevision = localItem.sessionRevision ?? 0;
  const serverRevision = serverPayload.revision ?? 0;
  const localTime = asTime(localItem.sessionSavedAt) || localItem.uploadedAt || 0;
  const serverTime = asTime(serverPayload.savedAt);
  const sameContent = fingerprint(localItem) === fingerprint(serverPayload);

  if (sameContent) {
    const newerServer = serverRevision > localRevision || (serverRevision === localRevision && serverTime >= localTime);
    return {
      item: newerServer ? applyServerDraft(localItem, serverPayload) : { ...localItem, sessionRestoreSource: 'device' },
      choice: newerServer ? 'server' : 'local',
      messageHe: newerServer ? 'הטיוטה שוחזרה מהשרת.' : 'הטיוטה המקומית תואמת לשרת.',
    };
  }

  if (serverRevision > localRevision || (serverRevision === localRevision && serverTime > localTime)) {
    return {
      item: applyServerDraft(localItem, serverPayload),
      choice: 'server',
      messageHe: 'נבחרה טיוטת השרת כי היא עדכנית יותר מהעותק במכשיר.',
    };
  }

  if (localRevision > serverRevision || (localRevision === serverRevision && localTime > serverTime)) {
    return {
      item: { ...localItem, sessionRestoreSource: 'device', sessionConflict: false },
      choice: 'local',
      messageHe: 'נשמרה הטיוטה המקומית כי היא עדכנית יותר מעותק השרת. העותק הישן לא דרס שינויים.',
    };
  }

  return {
    item: { ...localItem, sessionConflict: true, sessionRestoreSource: 'device' },
    choice: 'conflict',
    messageHe: 'נמצאו שתי טיוטות שונות באותו מועד. בחרו איזו גרסה להמשיך. לא בוצעה דריסה אוטומטית.',
  };
}

export function applyChosenSessionDraft(
  local: AiLeaseQueueItem,
  server: AiLeaseSessionPersistPayload,
  choice: 'local' | 'server',
): AiLeaseQueueItem {
  if (choice === 'server') return applyServerDraft(local, server);
  return { ...local, sessionConflict: false, sessionRestoreSource: 'device' };
}
