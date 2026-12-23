import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearAllAiLeaseQueueFiles,
  deleteAiLeaseQueueFile,
  loadAiLeaseQueueFile,
  saveAiLeaseQueueFile,
} from '../lib/aiLease/localQueueFileStore';
import { buildAiLeaseImportStoragePath, downloadAiLeaseStorageFile } from '../lib/aiLease/aiLeaseStorageUpload';
import { shouldRestoreLeaseFileFromServer } from '../lib/aiLease/restoreLeaseImportFile';
import { loadServerSessionDrafts, mergeQueueWithServerDrafts } from '../lib/aiLease/restoreAiLeaseServerDrafts';
import { applyChosenSessionDraft } from '../lib/aiLease/sessionDraftRestore';
import type { AiLeaseSessionPersistPayload } from '../lib/aiLease/sessionPersistPayload';
import { extractLeaseDocumentLocally, inspectLeasePdfPageCount } from '../lib/aiLease/extractLeaseDocument';
import { replaceDocumentPage, splitDocumentPages } from '../lib/aiLease/documentPageText';
import { fileContentHash } from '../lib/aiLease/fileContentHash';
import { persistAiLeaseImportJobs } from '../lib/aiLease/importJobStore';
import { findImportDuplicate } from '../lib/aiLease/leaseImportState';
import { resolveSyntheticFixtureId } from '../lib/aiLease/fixtureId';
import type { AiLeaseQueueItem } from '../lib/aiLease/mockProcessingPipeline';
import {
  enqueueSyntheticFixturesByName,
  enqueueUploads,
  processQueueItem,
  saveQueueItemOriginal,
  type ScanResultArchive,
  type SyntheticFixtureEnqueueSpec,
} from '../lib/aiLease/mockProcessingPipeline';
import { extractionRichnessScore } from '../lib/aiLease/extractionRichness';
import {
  clearAiLeaseQueueMeta,
  loadAiLeaseQueueMeta,
  saveAiLeaseQueueMeta,
} from '../lib/aiLease/queueMetaStore';
import { applyPipelineVersionUpgrade, reparseQueueItemFromStoredText } from '../lib/aiLease/extractionPipelineVersion';
import { loadAiLeaseMatchCatalog, suggestMatchFromCatalog } from '../lib/aiLease/liveMatchCatalog';
import { suggestMatchForExtraction } from '../lib/aiLease/mockMatchCatalog';
import { reconcileDiff } from '../lib/aiLease/reconcileDiff';

type InternalItem = AiLeaseQueueItem & { _file?: File };
const memoryFiles = new Map<string, File>();

export type DuplicateImportConflict = {
  file: File;
  existingId: string;
  contentHash: string;
};

export function useAiLeaseImportQueue(userId?: string | null) {
  const uid = userId || 'anon';
  const [items, setItems] = useState<InternalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const processingRef = useRef(false);
  const processingGenerationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const itemsRef = useRef<InternalItem[]>([]);
  const restoredRef = useRef(false);
  const [fileEpoch, setFileEpoch] = useState(0);
  const [draftPending, setDraftPending] = useState(false);
  const [blankSelection, setBlankSelection] = useState(false);
  const [duplicateConflict, setDuplicateConflict] = useState<DuplicateImportConflict | null>(null);
  const [fileAvailability, setFileAvailability] = useState<Record<string, boolean>>({});
  const [pipelineRefreshNoticeHe, setPipelineRefreshNoticeHe] = useState<string | null>(null);
  const [sessionRestoreNoticeHe, setSessionRestoreNoticeHe] = useState<string | null>(null);
  const [sessionConflicts, setSessionConflicts] = useState<
    Array<{ itemId: string; server: AiLeaseSessionPersistPayload; messageHe: string }>
  >([]);
  const serverDraftsRef = useRef<AiLeaseSessionPersistPayload[]>([]);

  useEffect(() => {
    itemsRef.current = items;
    if (restoredRef.current) {
      saveAiLeaseQueueMeta(uid, items);
      void persistAiLeaseImportJobs(uid, items);
    }
  }, [items, uid]);

  const refreshMatchAfterReparse = useCallback(async (item: AiLeaseQueueItem): Promise<AiLeaseQueueItem> => {
    if (!item.extraction) return item;
    const catalog = await loadAiLeaseMatchCatalog();
    const match = item.extraction.synthetic
      ? suggestMatchForExtraction(item.extraction)
      : suggestMatchFromCatalog(item.extraction, catalog);
    const reconcile =
      match.existingLease != null ? reconcileDiff(match.existingLease, item.extraction) : undefined;
    return { ...item, match, reconcile };
  }, []);

  useEffect(() => {
    const raw = loadAiLeaseQueueMeta(uid) as InternalItem[];
    restoredRef.current = true;
    let cancelled = false;
    void (async () => {
      let upgradedCount = 0;
      let restored = raw.map((row) => {
        const { item, upgraded } = applyPipelineVersionUpgrade(row);
        if (upgraded) upgradedCount += 1;
        return item;
      });
      if (uid !== 'anon') {
        const serverDrafts = await loadServerSessionDrafts(uid).catch(() => []);
        if (cancelled) return;
        serverDraftsRef.current = serverDrafts;
        const merged = mergeQueueWithServerDrafts(restored, serverDrafts);
        restored = merged.items as InternalItem[];
        setSessionConflicts(
          merged.conflicts.map((row) => ({
            itemId: row.item.id,
            server: serverDrafts.find((draft) => draft.queueItemId === row.item.id)!,
            messageHe: row.messageHe,
          })),
        );
        if (merged.noticesHe[0]) setSessionRestoreNoticeHe(merged.noticesHe[0]);
        else if (serverDrafts.length > 0 && raw.length === 0) {
          setSessionRestoreNoticeHe('הטיוטות שוחזרו מהשרת. אפשר להמשיך ממכשיר זה או אחרי התחברות מחדש.');
        }
      }
      if (cancelled) return;
      if (restored.length === 0) return;
      if (upgradedCount > 0) {
        setPipelineRefreshNoticeHe(
          `עודכן מנוע קריאת החוזה — ${upgradedCount} מסמך/ים רועננו מהטקסט השמור (ללא העלאה מחדש).`,
        );
      }
      setItems(restored);
      setDraftPending(true);
      setSelectedId(restored.find((row) => row.status !== 'duplicate_blocked')?.id ?? restored[0]?.id ?? null);
      setFileAvailability(Object.fromEntries(restored.map((row) => [row.id, false])));
      const availability: Record<string, boolean> = {};
      for (const row of restored) {
        const serverPath =
          row.storagePath ??
          (uid !== 'anon' ? buildAiLeaseImportStoragePath(uid, row.id, row.uploadFileName) : undefined);
        if ((shouldRestoreLeaseFileFromServer(row) || row.storageStatus === 'saved' || Boolean(row.sessionRestoreSource === 'server')) && serverPath) {
          const blob = await downloadAiLeaseStorageFile(serverPath);
          if (blob) {
            const file = new File([blob], row.uploadFileName, { type: blob.type || 'application/pdf' });
            memoryFiles.set(row.id, file);
            availability[row.id] = true;
            await saveAiLeaseQueueFile(row.id, file).catch(() => undefined);
            setItems((cur) =>
              cur.map((item) =>
                item.id === row.id
                  ? { ...item, fileRestoreSource: 'server', storagePath: serverPath, storageStatus: 'saved' }
                  : item,
              ),
            );
            continue;
          }
        }
        const local = await loadAiLeaseQueueFile(row.id).catch(() => null);
        if (local) {
          memoryFiles.set(row.id, local);
          availability[row.id] = true;
          const hash = row.contentHash || (await fileContentHash(local).catch(() => ''));
          setItems((cur) =>
            cur.map((item) =>
              item.id === row.id
                ? { ...item, fileRestoreSource: 'device', contentHash: hash && hash !== row.contentHash ? hash : item.contentHash }
                : item,
            ),
          );
          continue;
        }
        availability[row.id] = false;
      }
      if (cancelled) return;
      setFileAvailability(availability);
      setFileEpoch((n) => n + 1);
      if (upgradedCount > 0) {
        const catalogReady = await loadAiLeaseMatchCatalog();
        void catalogReady;
        const next = await Promise.all(restored.map((row) => refreshMatchAfterReparse(row)));
        if (!cancelled) setItems(next);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshMatchAfterReparse, uid]);

  const persistFile = useCallback(async (queueId: string, file: File) => {
    memoryFiles.set(queueId, file);
    setFileAvailability((cur) => ({ ...cur, [queueId]: true }));
    try {
      await saveAiLeaseQueueFile(queueId, file);
    } catch {
      /* memory fallback */
    }
  }, []);

  const resolveFile = useCallback(async (item: InternalItem): Promise<File | null> => {
    if (item._file) return item._file;
    const mem = memoryFiles.get(item.id);
    if (mem) return mem;
    try {
      return await loadAiLeaseQueueFile(item.id);
    } catch {
      return null;
    }
  }, []);

  const enqueueAcceptedFiles = useCallback(
    (list: File[], hashes: string[]) => {
      const { items: next, newIds } = enqueueUploads(itemsRef.current, list);
      for (const [index, id] of newIds.entries()) {
        const row = next.find((i) => i.id === id) as InternalItem | undefined;
        const hash = hashes[index];
        if (row && hash) row.contentHash = hash;
        if (row?._file) {
          row.fileSize = row._file.size;
          void persistFile(id, row._file);
          void inspectLeasePdfPageCount(row._file).then((pageCount) => {
            if (pageCount == null) return;
            setItems((cur) => cur.map((item) => (item.id === id ? { ...item, pageCount } : item)));
          });
        }
      }
      itemsRef.current = next as InternalItem[];
      setItems(next as InternalItem[]);
      setDraftPending(false);
      setBlankSelection(false);
      const pick =
        newIds.find((id) => next.find((row) => row.id === id)?.status !== 'duplicate_blocked') ?? newIds[0] ?? null;
      if (pick) setSelectedId(pick);
    },
    [persistFile],
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      void (async () => {
        const accepted: File[] = [];
        const hashes: string[] = [];
        for (const file of list) {
          const hash = await fileContentHash(file).catch(() => '');
          const existing = findImportDuplicate(itemsRef.current, {
            contentHash: hash || undefined,
            fixtureId: resolveSyntheticFixtureId(file.name),
            fileSize: file.size,
            fileName: file.name,
          });
          if (existing) {
            setDuplicateConflict({ file, existingId: existing.id, contentHash: hash });
            continue;
          }
          accepted.push(file);
          hashes.push(hash);
        }
        if (accepted.length > 0) enqueueAcceptedFiles(accepted, hashes);
      })();
    },
    [enqueueAcceptedFiles],
  );

  const runProcessing = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    const runGeneration = processingGenerationRef.current;
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const snapshot = itemsRef.current.filter((row) => row.status === 'queued');
      for (const item of snapshot) {
        if (abort.signal.aborted || runGeneration !== processingGenerationRef.current) break;
        if (item.status !== 'queued') continue;
        const file = await resolveFile(item);
        const hydrated = file ? { ...item, _file: file, fileSize: file.size } : item;
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...hydrated, status: 'processing', progress: 5, startedAt: Date.now(), lastProgressAt: Date.now() }
              : row,
          ),
        );
        const done = await processQueueItem(hydrated, {
          userId,
          signal: abort.signal,
          onProgress: (patch) => {
            if (runGeneration !== processingGenerationRef.current) return;
            setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...patch, _file: file ?? undefined } : row)));
          },
        });
        if (runGeneration !== processingGenerationRef.current) break;
        setItems((prev) => prev.map((row) => (row.id === item.id ? { ...done, _file: undefined } : row)));
      }
    } finally {
      processingRef.current = false;
      abortRef.current = null;
    }
  }, [resolveFile, userId]);

  const cancelProcessing = useCallback(() => {
    processingGenerationRef.current += 1;
    abortRef.current?.abort();
    processingRef.current = false;
    setItems((prev) =>
      prev.map((row) => {
        if (row.status !== 'processing') return row;
        if (row.scanArchive && !row.extraction) {
          return {
            ...row,
            status: 'ready' as const,
            progress: 100,
            progressPercent: 100,
            extraction: row.scanArchive.extraction,
            match: row.scanArchive.match,
            documentText: row.scanArchive.documentText,
            reconcile: row.scanArchive.reconcile,
            stageHe: 'הסריקה הופסקה — הוחזרה התוצאה הקודמת',
            scanArchive: undefined,
            errorMessage: undefined,
          };
        }
        return {
          ...row,
          status: 'queued' as const,
          progress: 0,
          progressPercent: null,
          stageHe: 'הסריקה נעצרה',
          errorMessage: undefined,
        };
      }),
    );
  }, []);

  const retryItem = useCallback((id: string, options?: { enhanced?: boolean }) => {
    setItems((prev) => {
      const next = prev.map((row) => {
        if (row.id !== id) return row;
        let scanArchive: ScanResultArchive | undefined = row.scanArchive;
        if (row.status === 'ready' && row.extraction) {
          scanArchive = {
            extraction: row.extraction,
            match: row.match,
            documentText: row.documentText,
            reconcile: row.reconcile,
            savedAt: Date.now(),
            richness: extractionRichnessScore(row.extraction),
          };
        }
        return {
          ...row,
          status: 'queued' as const,
          progress: 0,
          progressPercent: null,
          errorMessage: undefined,
          stalled: false,
          enhancedScan: Boolean(options?.enhanced),
          scanMode: row.status === 'ready' || options?.enhanced ? ('fresh' as const) : ('resume' as const),
          stageHe: options?.enhanced ? 'מוכן לסריקה משופרת' : 'מוכן לסריקה חוזרת',
          storageMessageHe: row.storageStatus === 'failed' ? 'המסמך ממתין לשמירה.' : row.storageMessageHe,
          scanArchive,
          scanRestoreOffer: false,
          scanMergeSummary: undefined,
        };
      });
      itemsRef.current = next;
      return next;
    });
  }, []);

  const restoreScanArchive = useCallback((id: string) => {
    setItems((prev) => {
      const next = prev.map((row) => {
        if (row.id !== id || !row.scanArchive) return row;
        return {
          ...row,
          status: 'ready' as const,
          extraction: row.scanArchive.extraction,
          match: row.scanArchive.match,
          documentText: row.scanArchive.documentText,
          reconcile: row.scanArchive.reconcile,
          progress: 100,
          progressPercent: 100,
          stageHe: 'הוחזרה תוצאת הסריקה הקודמת',
          scanArchive: undefined,
          scanRestoreOffer: false,
          errorMessage: undefined,
        };
      });
      itemsRef.current = next;
      return next;
    });
  }, []);

  /** Merges onto the latest in-memory row so back-to-back patches in one tick do not drop fields. */
  const getQueueItem = useCallback((id: string) => itemsRef.current.find((r) => r.id === id), []);

  const updateItem = useCallback((id: string, patch: Partial<AiLeaseQueueItem>): AiLeaseQueueItem | undefined => {
    const prev = itemsRef.current;
    const row = prev.find((r) => r.id === id);
    if (!row) return undefined;
    const merged = { ...row, ...patch };
    const next = prev.map((r) => (r.id === id ? merged : r));
    itemsRef.current = next;
    setItems(next);
    return merged;
  }, []);

  const clearQueue = useCallback(() => {
    abortRef.current?.abort();
    for (const item of items) {
      memoryFiles.delete(item.id);
      void deleteAiLeaseQueueFile(item.id);
    }
    void clearAllAiLeaseQueueFiles();
    clearAiLeaseQueueMeta(uid);
    setItems([]);
    setSelectedId(null);
    setDraftPending(false);
    setBlankSelection(false);
    setDuplicateConflict(null);
  }, [items, uid]);

  const acceptDraft = useCallback(() => {
    setDraftPending(false);
    setBlankSelection(false);
  }, []);

  const beginFreshImport = useCallback(() => {
    processingGenerationRef.current += 1;
    abortRef.current?.abort();
    processingRef.current = false;
    setItems((prev) =>
      prev.map((row) =>
        row.status === 'processing'
          ? {
              ...row,
              status: 'queued' as const,
              progress: 0,
              progressPercent: null,
              stageHe: 'הסריקה נעצרה',
              errorMessage: undefined,
            }
          : row,
      ),
    );
    setDraftPending(false);
    setBlankSelection(true);
    setSelectedId(null);
    setDuplicateConflict(null);
  }, []);

  const resumeItem = useCallback((id: string) => {
    setDraftPending(false);
    setBlankSelection(false);
    setSelectedId(id);
    setDuplicateConflict(null);
  }, []);

  const retryStorageSave = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((row) => row.id === id);
      if (!item) return;
      const file = await resolveFile(item);
      if (!file) {
        updateItem(id, {
          storageStatus: 'failed',
          storageMessageHe: 'הקובץ המקורי לא נמצא במכשיר. העלו את המסמך מחדש.',
        });
        return;
      }
      updateItem(id, { storageMessageHe: 'המסמך ממתין לשמירה.' });
      const saved = await saveQueueItemOriginal({ item, file, userId });
      updateItem(id, {
        storagePath: saved.storagePath,
        storageStatus: saved.storageStatus,
        storageMessageHe: saved.storageMessageHe,
        storageDiagCode: saved.storageDiagCode,
        storageFailureHistory: saved.storageFailureHistory,
      });
    },
    [resolveFile, updateItem, userId],
  );

  const reattachFile = useCallback(
    async (id: string, file: File) => {
      const hash = await fileContentHash(file).catch(() => '');
      await persistFile(id, file);
      updateItem(id, {
        uploadFileName: file.name,
        fileSize: file.size,
        contentHash: hash || undefined,
        errorMessage: undefined,
        storageMessageHe: 'הקובץ צורף מחדש. אפשר לנסות לשמור או לסרוק.',
      });
      setFileEpoch((n) => n + 1);
    },
    [persistFile, updateItem],
  );

  const removeDraft = useCallback(
    (id: string) => {
      memoryFiles.delete(id);
      void deleteAiLeaseQueueFile(id);
      setItems((prev) => {
        const next = prev.filter((row) => row.id !== id);
        itemsRef.current = next;
        return next;
      });
      setFileAvailability((cur) => {
        const next = { ...cur };
        delete next[id];
        return next;
      });
      setSelectedId((cur) => (cur === id ? null : cur));
      setDuplicateConflict((cur) => (cur?.existingId === id ? null : cur));
    },
    [],
  );

  const resolveDuplicate = useCallback(
    async (action: 'continue' | 'rescan' | 'retry_save' | 'replace') => {
      const conflict = duplicateConflict;
      if (!conflict) return;
      const existing = itemsRef.current.find((row) => row.id === conflict.existingId);
      setDuplicateConflict(null);
      if (!existing) {
        enqueueAcceptedFiles([conflict.file], [conflict.contentHash]);
        return;
      }
      if (action === 'replace') {
        removeDraft(existing.id);
        enqueueAcceptedFiles([conflict.file], [conflict.contentHash]);
        return;
      }
      await persistFile(existing.id, conflict.file);
      setDraftPending(false);
      setBlankSelection(false);
      setSelectedId(existing.id);
      if (action === 'rescan') {
        retryItem(existing.id);
      } else if (action === 'retry_save') {
        await retryStorageSave(existing.id);
      } else if (action === 'continue') {
        const { item: upgraded, upgraded: didUpgrade } = applyPipelineVersionUpgrade(existing);
        if (didUpgrade) {
          const withMatch = await refreshMatchAfterReparse(upgraded);
          setItems((prev) => prev.map((row) => (row.id === withMatch.id ? withMatch : row)));
          setPipelineRefreshNoticeHe('עודכן מנוע קריאת החוזה — הנתונים רועננו מהטקסט השמור.');
        }
      }
    },
    [
      duplicateConflict,
      enqueueAcceptedFiles,
      persistFile,
      refreshMatchAfterReparse,
      removeDraft,
      retryItem,
      retryStorageSave,
    ],
  );

  const reparseFromStoredText = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((row) => row.id === id);
      if (!item) return null;
      const result = reparseQueueItemFromStoredText(item);
      if (!result.upgraded) return result;
      const withMatch = await refreshMatchAfterReparse(result.item);
      setItems((prev) => prev.map((row) => (row.id === id ? withMatch : row)));
      if (result.suggestOcrRescan) {
        setPipelineRefreshNoticeHe(
          'העיבוד מחדש הושלם. אם הנתונים עדיין שגויים — ייתכן שצריך סריקת OCR מחדש.',
        );
      }
      return result;
    },
    [refreshMatchAfterReparse],
  );

  const [pageRescan, setPageRescan] = useState<{ id: string; page: number; startedAt: number } | null>(null);
  const pageAbortRef = useRef<AbortController | null>(null);

  const cancelPageRescan = useCallback(() => {
    pageAbortRef.current?.abort();
  }, []);

  /** OCR one page only, swap its text, then re-parse with the merge that keeps edited and confirmed values. */
  const rescanPage = useCallback(
    async (id: string, page: number): Promise<{ ok: boolean; messageHe: string }> => {
      const item = itemsRef.current.find((row) => row.id === id);
      if (!item?.documentText || processingRef.current || pageAbortRef.current) {
        return { ok: false, messageHe: 'אי אפשר לסרוק עמוד בזמן שסריקה אחרת פעילה.' };
      }
      const file = await resolveFile(item);
      if (!file) {
        return { ok: false, messageHe: 'הקובץ המקורי אינו זמין במכשיר. צרפו אותו מחדש כדי לסרוק עמוד.' };
      }
      const abort = new AbortController();
      pageAbortRef.current = abort;
      setPageRescan({ id, page, startedAt: Date.now() });
      try {
        const result = await extractLeaseDocumentLocally(file, {
          onlyPages: [page],
          enhanced: true,
          bypassCache: true,
          contentHash: item.contentHash,
          signal: abort.signal,
        });
        const block = splitDocumentPages(result.text).get(page);
        if (!block || !block.replace(/--- עמוד \d+ ---/, '').trim()) {
          return { ok: false, messageHe: `לא התקבל טקסט מעמוד ${page}. שאר העמודים לא השתנו.` };
        }
        const current = itemsRef.current.find((row) => row.id === id) ?? item;
        const documentText = replaceDocumentPage(current.documentText ?? item.documentText, page, block);
        const reparsed = reparseQueueItemFromStoredText({ ...current, documentText });
        const next = reparsed.upgraded ? await refreshMatchAfterReparse(reparsed.item) : { ...current, documentText };
        const stageHe = `עמוד ${page} נסרק מחדש. שאר העמודים לא נסרקו שוב.`;
        setItems((prev) =>
          prev.map((row) => (row.id === id ? ({ ...next, stageHe, _file: undefined } as InternalItem) : row)),
        );
        return { ok: true, messageHe: stageHe };
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return { ok: false, messageHe: `סריקת עמוד ${page} בוטלה. הטקסט הקודם נשמר.` };
        }
        return { ok: false, messageHe: `סריקת עמוד ${page} נכשלה. הטקסט הקודם נשמר.` };
      } finally {
        pageAbortRef.current = null;
        setPageRescan(null);
      }
    },
    [refreshMatchAfterReparse, resolveFile],
  );

  const loadFixturesByName = useCallback(
    (specs: SyntheticFixtureEnqueueSpec[]) => {
      if (specs.length === 0) return;
      const { items: next, newIds } = enqueueSyntheticFixturesByName(itemsRef.current, specs);
      for (const id of newIds) {
        const row = next.find((i) => i.id === id) as InternalItem | undefined;
        if (row?._file) void persistFile(id, row._file);
      }
      itemsRef.current = next as InternalItem[];
      setItems(next as InternalItem[]);
      setDraftPending(false);
      setBlankSelection(false);
      const pick =
        newIds.find((id) => next.find((row) => row.id === id)?.status !== 'duplicate_blocked') ?? newIds[0] ?? null;
      if (pick) setSelectedId(pick);
    },
    [persistFile],
  );

  const selected = draftPending || blankSelection
    ? null
    : items.find((i) => i.id === selectedId) ??
      items.find((i) => i.status !== 'duplicate_blocked') ??
      items[0] ??
      null;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    const current = selectedRef.current;
    if (!current) {
      setSelectedFile(null);
      return;
    }
    void resolveFile(current).then((file) => {
      setSelectedFile(file);
      setFileAvailability((cur) => ({ ...cur, [current.id]: Boolean(file) }));
    });
  }, [fileEpoch, resolveFile, selected?.id]);

  return {
    items,
    selected,
    selectedFile,
    selectedId,
    setSelectedId,
    addFiles,
    loadFixturesByName,
    runProcessing,
    cancelProcessing,
    retryItem,
    retryStorageSave,
    updateItem,
    getQueueItem,
    clearQueue,
    draftPending,
    acceptDraft,
    beginFreshImport,
    resumeItem,
    blankSelection,
    duplicateConflict,
    resolveDuplicate,
    reattachFile,
    removeDraft,
    restoreScanArchive,
    fileAvailability,
    pipelineRefreshNoticeHe,
    dismissPipelineRefreshNotice: () => setPipelineRefreshNoticeHe(null),
    sessionRestoreNoticeHe,
    sessionConflicts,
    resolveSessionConflict: (itemId: string, choice: 'local' | 'server') => {
      const conflict = sessionConflicts.find((row) => row.itemId === itemId);
      if (!conflict) return;
      setItems((cur) =>
        cur.map((item) => (item.id === itemId ? applyChosenSessionDraft(item, conflict.server, choice) : item)),
      );
      setSessionConflicts((cur) => cur.filter((row) => row.itemId !== itemId));
      setSessionRestoreNoticeHe(
        choice === 'server' ? 'נבחרה טיוטת השרת.' : 'נשמרה הטיוטה המקומית. עותק השרת לא דרס את השינויים.',
      );
    },
    reparseFromStoredText,
    rescanPage,
    cancelPageRescan,
    pageRescan,
  };
}
