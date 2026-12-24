import {
  inferUploadDocumentKind,
  syntheticFixtureUploadFileName,
  type AiLeaseUploadDocumentKind,
} from './documentKind';
import { maybeUploadAiLeaseImportFile, uploadAiLeaseSessionJson } from './aiLeaseStorageUpload';
import { buildAiLeaseSessionPersistPayload } from './sessionPersistPayload';
import { resolveSyntheticFixtureId } from './fixtureId';
import { loadSyntheticFixture, parseAiLeaseExtractionJson } from './loadFixture';
import { createAttachmentStub } from './attachments';
import { reconcileDiff } from './reconcileDiff';
import { runLeaseDocumentIntelligence } from './documentIntelligence';
import { extractLeaseDocumentLocally } from './extractLeaseDocument';
import { measurablePercent, stageLabelHe, type LeaseExtractProgress } from './extractProgress';
import { extractionRichnessScore, isRicherExtraction } from './extractionRichness';
import {
  mergeDocumentTextsScored,
  mergeScanExtractions,
  type ScanMergeSummary,
} from './mergeScanExtractions';
import { loadAiLeaseMatchCatalog, suggestMatchFromCatalog } from './liveMatchCatalog';
import { suggestMatchForExtraction } from './mockMatchCatalog';
import { loadStandInText } from './standInContent';
import { getAiLeaseProcessingProvider, resolveProcessingProviderIdForFileName } from './processingProvider';
import { isDemoMode } from '../services/serviceHelpers';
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
import type { LeaseImportOperationKind } from './leaseImportOperationKind';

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
  fileRestoreSource?: 'server' | 'device';
  storageMessageHe?: string;
  storageDiagCode?: string;
  storageFailureHistory?: string[];
  attachmentStub?: import('./types').AiLeaseAttachmentStub;
  fileFingerprint?: string;
  contentHash?: string;
  wizardStep?: 1 | 2 | 3 | 4;
  /** Explicit user decisions from the review step (never set by automatic detection). */
  fieldReview?: import('./leaseImportReviewGate').FieldReviewState;
  reviewReached?: boolean;
  pageCount?: number | null;
  fileSize?: number;
  stageHe?: string;
  currentPage?: number | null;
  progressPercent?: number | null;
  startedAt?: number;
  lastProgressAt?: number;
  stalled?: boolean;
  extractTimingsMs?: Record<string, number>;
  enhancedScan?: boolean;
  /** `fresh` = real new OCR (no cached pages, new worker); `resume` = reuse pages already read. */
  scanMode?: 'fresh' | 'resume';
  /** Set when extraction was re-parsed from cached OCR after a pipeline version bump. */
  pipelineReparsedAt?: number;
  /** Prevents repeat auto-upgrade loops for the same pipeline generation. */
  pipelineUpgradeVersion?: number;
  reconcileDecisions?: Partial<Record<string, 'pending' | 'approved' | 'rejected'>>;
  extendedFieldDecisions?: Partial<Record<string, 'pending' | 'approved' | 'rejected'>>;
  approvedContactFields?: string[];
  appliedPlanSignature?: string;
  /** Property the import was started from, before any match was chosen. */
  contextPropertyId?: string;
  suggestOcrRescanAfterReparse?: boolean;
  importOperationKind?: LeaseImportOperationKind;
  sessionRevision?: number;
  sessionSavedAt?: string;
  sessionRestoreSource?: 'server' | 'device' | 'merged';
  sessionConflict?: boolean;
  /** Frozen prior scan while a new OCR run is in progress (rescan). */
  scanArchive?: ScanResultArchive;
  /** User can roll back when the latest scan is poorer than the archive. */
  scanRestoreOffer?: boolean;
  scanMergeSummary?: ScanMergeSummary;
  ocrPagesCompleted?: number;
};

export type ScanResultArchive = {
  extraction: AiLeaseExtraction;
  match?: AiLeaseMatchSuggestion;
  documentText?: string;
  reconcile?: AiLeaseReconcileResult;
  savedAt: number;
  richness: number;
};

function overallPercentFromExtractProgress(progress: LeaseExtractProgress): number | null {
  const total = progress.pagesTotal ?? progress.pageCount;
  if (progress.stage === 'text' && total) {
    return measurablePercent(progress.pagesDone || progress.page || 0, total, 12, 32);
  }
  if (progress.stage === 'ocr' && total) {
    const done = progress.pagesDone > 0 ? progress.pagesDone : Math.max(0, (progress.page ?? 1) - 1);
    return measurablePercent(done, total, 33, 78);
  }
  if (progress.stage === 'merge') return 84;
  if (progress.stage === 'open') return 8;
  if (progress.stage === 'render' || progress.stage === 'assets') return 10;
  return progress.percent;
}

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
    const fp = item.contentHash || (item as AiLeaseQueueItem & { fileFingerprint?: string }).fileFingerprint;
    const recoverable =
      item.status === 'error' ||
      item.status === 'duplicate_blocked' ||
      item.storageStatus === 'failed' ||
      (item.status === 'ready' && !item.extraction);
    if (fp && !recoverable) {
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
      fileSize: file.size,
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

async function parseUploadedFile(
  file: File,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: LeaseExtractProgress) => void;
    enhanced?: boolean;
    contentHash?: string;
    bypassCache?: boolean;
  },
): Promise<{
  extraction: AiLeaseExtraction;
  documentText: string;
  methodHe?: string;
  timingsMs?: Record<string, number>;
  validationIssues?: import('./validateExtraction').AiLeaseValidationIssue[];
}> {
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
  const local = await extractLeaseDocumentLocally(file, {
    signal: options?.signal,
    enhanced: options?.enhanced,
    contentHash: options?.contentHash,
    bypassCache: options?.bypassCache,
    onProgress: options?.onProgress,
  });
  const { extraction, validation } = runLeaseDocumentIntelligence({
    fileName: file.name,
    text: local.text,
    pageCount: local.pageCount,
  });
  return {
    extraction,
    documentText: local.text,
    methodHe: local.methodHe,
    timingsMs: local.timingsMs,
    validationIssues: validation.ok ? undefined : validation.issues,
  };
}

/**
 * מעבד פריטי תור — סימולציה מקומית בלבד, ללא ספק AI וללא כתיבה ל-Supabase.
 */
export async function processQueueItem(
  item: AiLeaseQueueItem,
  options?: {
    userId?: string | null;
    signal?: AbortSignal;
    onProgress?: (patch: Partial<AiLeaseQueueItem>) => void;
  },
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
  const startedAt = Date.now();
  let working: InternalQueueItem = {
    ...item,
    status: 'processing',
    progress: 8,
    progressPercent: 8,
    stageHe: stageLabelHe('upload'),
    startedAt,
    lastProgressAt: startedAt,
    stalled: false,
    fileSize: file.size,
  };
  const providerTrace: string[] = [];
  const publish = (patch: Partial<AiLeaseQueueItem>) => {
    working = { ...working, ...patch, lastProgressAt: Date.now(), stalled: false };
    options?.onProgress?.(working);
  };
  publish({});

  try {
    if (options?.signal?.aborted) throw new DOMException('הקריאה בוטלה.', 'AbortError');
    const ingest = await provider.runIngestStub({
      fileName: file.name,
      documentKind: item.documentKind,
    });
    providerTrace.push(ingest.messageHe);
    publish({ progress: 18, progressPercent: 18, stageHe: stageLabelHe('upload'), providerTrace: [...providerTrace] });
    const storage = await maybeUploadAiLeaseImportFile({
      userId: options?.userId,
      queueItemId: item.id,
      file,
    });
    providerTrace.push(storage.messageHe);
    publish({
      storagePath: storage.path ?? undefined,
      storageStatus: storage.status,
      storageMessageHe: storage.messageHe,
      storageDiagCode: storage.diagCode,
      storageFailureHistory:
        storage.status === 'failed'
          ? [...(working.storageFailureHistory ?? []), storage.diagCode ?? 'unknown']
          : working.storageFailureHistory,
      providerTrace: [...providerTrace],
      progress: 28,
      progressPercent: storage.status === 'saved' ? 28 : null,
      stageHe: storage.status === 'saved' ? 'הקובץ נשמר באחסון פרטי' : storage.messageHe,
    });
    const extractTrace = await provider.runExtractStub({
      fileName: file.name,
      documentKind: item.documentKind,
      fixtureId: fixtureHint,
    });
    providerTrace.push(extractTrace.messageHe);

    const parsed = await parseUploadedFile(file, {
      signal: options?.signal,
      enhanced: Boolean(item.enhancedScan),
      contentHash: item.contentHash,
      bypassCache: item.scanMode === 'fresh',
      onProgress: (progress) => {
        const overall = overallPercentFromExtractProgress(progress);
        const ocrPagesCompleted =
          progress.stage === 'ocr' ? progress.pagesDone : working.ocrPagesCompleted ?? 0;
        publish({
          progress: overall ?? working.progress,
          progressPercent: overall,
          stageHe: progress.page
            ? `${progress.stageHe} · עמוד ${progress.page}${progress.pageCount ? ` מתוך ${progress.pageCount}` : ''}`
            : progress.stageHe,
          currentPage: progress.page,
          pageCount: progress.pageCount ?? working.pageCount,
          ocrPagesCompleted,
        });
      },
    });
    if (parsed.methodHe) providerTrace.push(parsed.methodHe);
    let extraction = parsed.extraction;
    let documentText = parsed.documentText;
    let scanMergeSummary: ScanMergeSummary | undefined;
    const archive = item.scanArchive;
    if (archive?.extraction) {
      const merged = mergeScanExtractions(archive.extraction, extraction);
      extraction = merged.extraction;
      const texts = mergeDocumentTextsScored(archive.documentText ?? '', documentText);
      documentText = texts.text;
      scanMergeSummary = { ...merged.summary, pagesImproved: texts.pagesImproved };
    }
    publish({
      progress: 88,
      progressPercent: 88,
      extraction,
      extractTimingsMs: parsed.timingsMs,
      pageCount: parsed.extraction.document_meta.page_count,
      stageHe: 'מזהה את פרטי ההסכם',
    });
    publish({ progress: 92, progressPercent: 92, documentText, extraction, stageHe: stageLabelHe('match') });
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
    const poorerThanArchive =
      archive?.extraction && !scanMergeSummary
        ? !isRicherExtraction(extraction, archive.extraction) &&
          extractionRichnessScore(extraction) < archive.richness - 1
        : scanMergeSummary
          ? scanMergeSummary.mergedRichness < archive!.richness - 1
          : false;

    const ready: AiLeaseQueueItem = {
      ...stripInternal(working),
      status: 'ready',
      progress: 100,
      progressPercent: 100,
      stageHe: scanMergeSummary
        ? 'הסריקה הושלמה — אוחדו נתונים מהסריקה הנוכחית והקודמת'
        : poorerThanArchive
          ? 'הסריקה הסתיימה — התוצאה החדשה חלשה מהקודמת'
          : 'הסריקה הושלמה',
      currentPage: readyPageCount(working),
      extraction,
      documentText,
      match,
      reconcile,
      providerTrace: [...providerTrace],
      storagePath: working.storagePath,
      storageStatus: working.storageStatus,
      storageMessageHe: working.storageMessageHe,
      attachmentStub,
      scanRestoreOffer: poorerThanArchive,
      scanArchive: poorerThanArchive ? archive : undefined,
      scanMergeSummary,
      extractTimingsMs: parsed.timingsMs,
    };
    if (options?.userId && ready.storageStatus === 'saved') {
      const payload = buildAiLeaseSessionPersistPayload({ ...ready, extraction, match, reconcile });
      await uploadAiLeaseSessionJson({
        userId: options.userId,
        queueItemId: item.id,
        payload,
      });
      ready.sessionRevision = payload.revision;
      ready.sessionSavedAt = payload.savedAt;
    }
    return ready;
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    const message = aborted
      ? 'הסריקה נעצרה. הקובץ נשמר ואפשר לנסות שוב.'
      : humanExtractErrorHe(err instanceof Error ? err.message : '');
    return {
      ...stripInternal(working),
      status: aborted ? 'queued' : 'error',
      progress: aborted ? 0 : working.progress,
      progressPercent: aborted ? null : working.progressPercent,
      errorMessage: aborted ? undefined : message,
      stageHe: aborted ? 'הסריקה נעצרה' : 'לא הצלחנו לקרוא את המסמך במלואו',
    };
  }
}

function readyPageCount(item: AiLeaseQueueItem): number | null {
  return item.pageCount ?? item.extraction?.document_meta.page_count ?? null;
}

function stripInternal(item: InternalQueueItem): AiLeaseQueueItem {
  const { _file: _ignored, ...rest } = item;
  return rest;
}

export async function saveQueueItemOriginal(input: {
  item: AiLeaseQueueItem;
  file: File;
  userId?: string | null;
}): Promise<AiLeaseQueueItem> {
  const storage = await maybeUploadAiLeaseImportFile({
    userId: input.userId,
    queueItemId: input.item.id,
    file: input.file,
  });
  return {
    ...input.item,
    storagePath: storage.path ?? undefined,
    storageStatus: storage.status,
    storageMessageHe: storage.messageHe,
    storageDiagCode: storage.diagCode,
    storageFailureHistory:
      storage.status === 'failed'
        ? [...(input.item.storageFailureHistory ?? []), storage.diagCode ?? 'unknown']
        : input.item.storageFailureHistory,
  };
}

export function humanExtractErrorHe(raw: string): string {
  const text = raw.trim();
  if (!text) return 'לא ניתן לקרוא את המסמך. אפשר לנסות שוב או להמשיך ידנית.';
  if (/invalid pdf|pdf structure|password required|missing pdf/i.test(text)) {
    return 'לא ניתן לקרוא את קובץ ה-PDF. העלו קובץ תקין או סריקה ברורה.';
  }
  if (
    /[\u0590-\u05FF]/.test(text) &&
    !/invalid|exception|typeerror|syntaxerror|pgrst|postgres|42501|jwt|uuid|\/imports\//i.test(text) &&
    !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text)
  ) {
    return text;
  }
  return 'לא ניתן לקרוא את המסמך. אפשר לנסות שוב או להמשיך ידנית.';
}

export function queueStatusLabelHe(status: AiLeaseQueueStatus): string {
  switch (status) {
    case 'queued':
      return 'בתור';
    case 'processing':
      return 'מעבד';
    case 'ready':
      return 'הסריקה הסתיימה';
    case 'error':
      return 'שגיאה';
    case 'duplicate_blocked':
      return 'כפילות — חסום';
    default:
      return status;
  }
}