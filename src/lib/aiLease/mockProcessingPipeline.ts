import {
  inferUploadDocumentKind,
  syntheticFixtureUploadFileName,
  type AiLeaseUploadDocumentKind,
} from './documentKind';
import { maybeUploadAiLeaseImportFile, uploadAiLeaseSessionJson } from './aiLeaseStorageUpload';
import { resolveSyntheticFixtureId } from './fixtureId';
import { loadSyntheticFixture, parseAiLeaseExtractionJson } from './loadFixture';
import { createAttachmentStub } from './attachments';
import { reconcileDiff } from './reconcileDiff';
import { extractLeaseDocumentLocally } from './extractLeaseDocument';
import { loadAiLeaseMatchCatalog, suggestMatchFromCatalog } from './liveMatchCatalog';
import { suggestMatchForExtraction } from './mockMatchCatalog';
import { parseLeaseTextToExtraction } from './parseLeaseTextToExtraction';
import { loadStandInText } from './standInContent';
import { getAiLeaseProcessingProvider, resolveProcessingProviderIdForFileName } from './processingProvider';
import { isDemoMode } from '../services/serviceHelpers';
import { validateAiLeaseExtraction } from './validateExtraction';
import { createAddendumVersionMeta, createPrimaryVersionMeta } from './versioning';
import { fileFingerprint } from './queueMetaStore';
import type {
  AiLeaseDocumentVersionMeta,
  AiLeaseExtraction,
  AiLeaseMatchRefs,
  AiLeaseQueueStatus,
  AiLeaseReconcileResult,
} from './types';
import type { AiLeaseMatchSuggestion } from './mockMatchCatalog';

export type AiLeaseQueueItem = {
  id: string;
  uploadFileName: string;
  uploadedAt: number;
  status: AiLeaseQueueStatus;
  progress: number;
  errorMessage?: string;
  duplicateOfQueueId?: string;
  extraction?: AiLeaseExtraction;
  documentText?: string;
  match?: AiLeaseMatchSuggestion;
  matchOverrides?: Partial<AiLeaseMatchRefs>;
  reconcile?: AiLeaseReconcileResult;
  versionMeta: AiLeaseDocumentVersionMeta;
  documentKind: AiLeaseUploadDocumentKind;
  processingProviderId: string;
  providerTrace?: string[];
  storagePath?: string;
  storageStatus?: 'saved' | 'local_only' | 'failed';
  storageMessageHe?: string;
  attachmentStub?: import('./types').AiLeaseAttachmentStub;
  fileFingerprint?: string;
};

export { resolveSyntheticFixtureId } from './fixtureId';

function newQueueId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isAddendumFileName(fileName: string): boolean {
  return /-addendum/i.test(fileName);
}

function versionMetaForUpload(fileName: string, existing: AiLeaseQueueItem[]): AiLeaseDocumentVersionMeta {
  if (!isAddendumFileName(fileName)) {
    return createPrimaryVersionMeta(fileName);
  }
  const fixtureId = resolveSyntheticFixtureId(fileName);
  const parent = existing.find((row) => {
    if (row.status === 'error' || row.status === 'duplicate_blocked') return false;
    if (row.versionMeta.document_role !== 'primary') return false;
    const parentFixture = row.extraction?.fixture_id ?? resolveSyntheticFixtureId(row.uploadFileName);
    return fixtureId != null && parentFixture === fixtureId;
  });
  if (parent) {
    return createAddendumVersionMeta(parent.id, 2, fileName);
  }
  return {
    document_role: 'addendum',
    revision: 2,
    parent_queue_item_id: null,
    label: fileName,
  };
}

export type SyntheticFixtureEnqueueSpec = {
  fixtureId: string;
  documentKind?: AiLeaseUploadDocumentKind;
  asAddendum?: boolean;
};

export function enqueueSyntheticFixturesByName(
  existing: AiLeaseQueueItem[],
  specs: SyntheticFixtureEnqueueSpec[],
): { items: AiLeaseQueueItem[]; newIds: string[] } {
  const files = specs.map((spec) => {
    const kind = spec.documentKind ?? 'pdf';
    const base = spec.asAddendum
      ? `${spec.fixtureId}-addendum.pdf`
      : syntheticFixtureUploadFileName(spec.fixtureId, kind);
    return new File([''], base, { type: 'application/octet-stream' });
  });
  return enqueueUploads(existing, files);
}

export function enqueueUploads(
  existing: AiLeaseQueueItem[],
  files: File[],
): { items: AiLeaseQueueItem[]; newIds: string[] } {
  const seenFixtureInBatch = new Map<string, string>();
  const seenFixtureInQueue = new Map<string, string>();
  const seenFileInBatch = new Map<string, string>();
  const seenFileInQueue = new Map<string, string>();
  for (const item of existing) {
    const fixtureFromName = resolveSyntheticFixtureId(item.uploadFileName);
    if (fixtureFromName && item.status !== 'error' && item.status !== 'duplicate_blocked') {
      seenFixtureInQueue.set(fixtureFromName, item.id);
    }
    if (item.extraction?.fixture_id && item.status !== 'error') {
      seenFixtureInQueue.set(item.extraction.fixture_id, item.id);
    }
    const fp = (item as AiLeaseQueueItem & { fileFingerprint?: string }).fileFingerprint;
    if (fp && item.status !== 'error' && item.status !== 'duplicate_blocked') {
      seenFileInQueue.set(fp, item.id);
    }
  }

  const newItems: AiLeaseQueueItem[] = [];
  const newIds: string[] = [];

  for (const file of files) {
    const id = newQueueId();
    const fixtureHint = resolveSyntheticFixtureId(file.name);
    const fingerprint = fileFingerprint(file);
    let duplicateOfQueueId: string | undefined;
    if (fixtureHint) {
      duplicateOfQueueId = seenFixtureInBatch.get(fixtureHint) ?? seenFixtureInQueue.get(fixtureHint);
    }
    if (!duplicateOfQueueId) {
      duplicateOfQueueId = seenFileInBatch.get(fingerprint) ?? seenFileInQueue.get(fingerprint);
    }

    const item: AiLeaseQueueItem = {
      id,
      uploadFileName: file.name,
      uploadedAt: Date.now(),
      status: duplicateOfQueueId ? 'duplicate_blocked' : 'queued',
      progress: duplicateOfQueueId ? 100 : 0,
      duplicateOfQueueId,
      versionMeta: versionMetaForUpload(file.name, [...existing, ...newItems]),
      documentKind: inferUploadDocumentKind(file.name),
      processingProviderId: resolveProcessingProviderIdForFileName(file.name),
      fileFingerprint: fingerprint,
      _file: file,
    } as AiLeaseQueueItem & { _file: File; fileFingerprint: string };

    newItems.push(item);
    newIds.push(id);
    if (fixtureHint && !duplicateOfQueueId) seenFixtureInBatch.set(fixtureHint, id);
    if (!duplicateOfQueueId) seenFileInBatch.set(fingerprint, id);
  }

  return { items: [...existing, ...newItems], newIds };
}

type InternalQueueItem = AiLeaseQueueItem & { _file?: File };

async function parseUploadedFile(file: File): Promise<{ extraction: AiLeaseExtraction; documentText: string; methodHe?: string }> {
  const fixtureId = resolveSyntheticFixtureId(file.name);
  if (file.name.toLowerCase().endsWith('.json')) {
    const text = await file.text();
    const json: unknown = JSON.parse(text);
    const extraction = parseAiLeaseExtractionJson(json);
    return { extraction, documentText: text };
  }
  if (fixtureId) {
    if (!isDemoMode()) {
      throw new Error('קובץ סינתטי אינו מעובד בפרודקשן. העלו חוזה PDF או DOCX אמיתי.');
    }
    const extraction = loadSyntheticFixture(fixtureId);
    const documentText = await loadStandInText(extraction.document_meta.stand_in_file);
    return { extraction, documentText };
  }
  const local = await extractLeaseDocumentLocally(file);
  const extraction = parseLeaseTextToExtraction({
    fileName: file.name,
    text: local.text,
    pageCount: local.pageCount,
  });
  const validated = validateAiLeaseExtraction(extraction);
  if (!validated.ok) {
    const detail = validated.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    throw new Error(`חילוץ לא תקין: ${detail}`);
  }
  return { extraction: validated.data, documentText: local.text, methodHe: local.methodHe };
}

/**
 * מעבד פריטי תור — סימולציה מקומית בלבד, ללא ספק AI וללא כתיבה ל-Supabase.
 */
export async function processQueueItem(
  item: AiLeaseQueueItem,
  options?: { userId?: string | null },
): Promise<AiLeaseQueueItem> {
  const internal = item as InternalQueueItem;
  if (item.status === 'duplicate_blocked' || item.status === 'ready' || item.status === 'error') {
    return item;
  }
  const file = internal._file;
  if (!file) {
    return {
      ...item,
      status: 'error',
      errorMessage: 'קובץ מקורי לא נמצא בזיכרון — העלו מחדש',
      progress: 100,
    };
  }

  const provider = getAiLeaseProcessingProvider(item.processingProviderId);
  const fixtureHint = resolveSyntheticFixtureId(file.name);
  let working: InternalQueueItem = { ...item, status: 'processing', progress: 15 };
  const providerTrace: string[] = [];
  await delay(400);

  try {
    const ingest = await provider.runIngestStub({
      fileName: file.name,
      documentKind: item.documentKind,
    });
    providerTrace.push(ingest.messageHe);
    working = { ...working, progress: 35, providerTrace: [...providerTrace] };
    const storage = await maybeUploadAiLeaseImportFile({
      userId: options?.userId,
      queueItemId: item.id,
      file,
    });
    providerTrace.push(storage.messageHe);
    working = {
      ...working,
      storagePath: storage.path ?? undefined,
      storageStatus: storage.status,
      storageMessageHe: storage.messageHe,
      providerTrace: [...providerTrace],
    };
    const extractTrace = await provider.runExtractStub({
      fileName: file.name,
      documentKind: item.documentKind,
      fixtureId: fixtureHint,
    });
    providerTrace.push(extractTrace.messageHe);

    const parsed = await parseUploadedFile(file);
    if (parsed.methodHe) providerTrace.push(parsed.methodHe);
    const extraction = parsed.extraction;
    working = { ...working, progress: 55, extraction };
    const documentText = parsed.documentText;
    working = { ...working, progress: 75, documentText };
    const catalog = await loadAiLeaseMatchCatalog();
    const match = extraction.synthetic
      ? suggestMatchForExtraction(extraction)
      : suggestMatchFromCatalog(extraction, catalog);
    const reconcile =
      match.existingLease != null ? reconcileDiff(match.existingLease, extraction) : undefined;
    const attachmentStub = createAttachmentStub({
      queueItemId: item.id,
      fileName: file.name,
      versionMeta: item.versionMeta,
      leaseId: match.refs.lease_id,
    });
    const ready: AiLeaseQueueItem = {
      ...stripInternal(working),
      status: 'ready',
      progress: 100,
      match,
      reconcile,
      providerTrace: [...providerTrace],
      storagePath: working.storagePath,
      storageStatus: working.storageStatus,
      storageMessageHe: working.storageMessageHe,
      attachmentStub,
    };
    if (options?.userId && ready.storageStatus === 'saved') {
      await uploadAiLeaseSessionJson({
        userId: options.userId,
        queueItemId: item.id,
        payload: {
          queueItemId: item.id,
          fileName: item.uploadFileName,
          storagePath: ready.storagePath,
          extraction,
          match,
          reconcile,
          versionMeta: item.versionMeta,
          status: 'ready',
          savedAt: new Date().toISOString(),
        },
      });
    }
    return ready;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'שגיאה לא צפויה בעיבוד';
    return {
      ...stripInternal(working),
      status: 'error',
      progress: 100,
      errorMessage: message,
    };
  }
}

function stripInternal(item: InternalQueueItem): AiLeaseQueueItem {
  const { _file: _ignored, ...rest } = item;
  return rest;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function queueStatusLabelHe(status: AiLeaseQueueStatus): string {
  switch (status) {
    case 'queued':
      return 'בתור';
    case 'processing':
      return 'מעבד';
    case 'ready':
      return 'מוכן לבדיקה';
    case 'error':
      return 'שגיאה';
    case 'duplicate_blocked':
      return 'כפילות — חסום';
    default:
      return status;
  }
}