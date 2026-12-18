import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearAllAiLeaseQueueFiles,
  deleteAiLeaseQueueFile,
  loadAiLeaseQueueFile,
  saveAiLeaseQueueFile,
} from '../lib/aiLease/localQueueFileStore';
import { downloadAiLeaseStorageFile } from '../lib/aiLease/aiLeaseStorageUpload';
import type { AiLeaseQueueItem } from '../lib/aiLease/mockProcessingPipeline';
import {
  enqueueSyntheticFixturesByName,
  enqueueUploads,
  processQueueItem,
  type SyntheticFixtureEnqueueSpec,
} from '../lib/aiLease/mockProcessingPipeline';
import {
  clearAiLeaseQueueMeta,
  loadAiLeaseQueueMeta,
  saveAiLeaseQueueMeta,
} from '../lib/aiLease/queueMetaStore';

type InternalItem = AiLeaseQueueItem & { _file?: File };
const memoryFiles = new Map<string, File>();

export function useAiLeaseImportQueue(userId?: string | null) {
  const uid = userId || 'anon';
  const [items, setItems] = useState<InternalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const processingRef = useRef(false);
  const itemsRef = useRef<InternalItem[]>([]);
  const restoredRef = useRef(false);
  const [fileEpoch, setFileEpoch] = useState(0);

  useEffect(() => {
    itemsRef.current = items;
    if (restoredRef.current) saveAiLeaseQueueMeta(uid, items);
  }, [items, uid]);

  useEffect(() => {
    const restored = loadAiLeaseQueueMeta(uid) as InternalItem[];
    restoredRef.current = true;
    if (restored.length === 0) return;
    setItems(restored);
    setSelectedId(restored.find((row) => row.status !== 'duplicate_blocked')?.id ?? restored[0]?.id ?? null);
    void (async () => {
      for (const row of restored) {
        const local = await loadAiLeaseQueueFile(row.id).catch(() => null);
        if (local) {
          memoryFiles.set(row.id, local);
          continue;
        }
        if (row.storagePath) {
          const blob = await downloadAiLeaseStorageFile(row.storagePath);
          if (blob) {
            const file = new File([blob], row.uploadFileName, { type: blob.type });
            memoryFiles.set(row.id, file);
            await saveAiLeaseQueueFile(row.id, file).catch(() => undefined);
          }
        }
      }
      setFileEpoch((n) => n + 1);
    })();
  }, [uid]);

  const persistFile = useCallback(async (queueId: string, file: File) => {
    memoryFiles.set(queueId, file);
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

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      setItems((prev) => {
        const { items: next, newIds } = enqueueUploads(prev, list);
        for (const id of newIds) {
          const row = next.find((i) => i.id === id) as InternalItem | undefined;
          if (row?._file) void persistFile(id, row._file);
        }
        if (newIds.length > 0) {
          setSelectedId((cur) => cur ?? newIds.find((id) => {
            const row = next.find((i) => i.id === id);
            return row && row.status !== 'duplicate_blocked';
          }) ?? newIds[0]);
        }
        return next as InternalItem[];
      });
    },
    [persistFile],
  );

  const runProcessing = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      const snapshot = itemsRef.current.filter((row) => row.status === 'queued');
      for (const item of snapshot) {
        if (item.status !== 'queued') continue;
        const file = await resolveFile(item);
        const hydrated = file ? { ...item, _file: file } : item;
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...hydrated, status: 'processing', progress: 5 } : row)),
        );
        const done = await processQueueItem(hydrated, { userId });
        memoryFiles.delete(item.id);
        setItems((prev) => prev.map((row) => (row.id === item.id ? { ...done, _file: undefined } : row)));
      }
    } finally {
      processingRef.current = false;
    }
  }, [resolveFile, userId]);

  const updateItem = useCallback((id: string, patch: Partial<AiLeaseQueueItem>) => {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, []);

  const clearQueue = useCallback(() => {
    for (const item of items) {
      memoryFiles.delete(item.id);
      void deleteAiLeaseQueueFile(item.id);
    }
    void clearAllAiLeaseQueueFiles();
    clearAiLeaseQueueMeta(uid);
    setItems([]);
    setSelectedId(null);
  }, [items, uid]);

  const loadFixturesByName = useCallback(
    (specs: SyntheticFixtureEnqueueSpec[]) => {
      if (specs.length === 0) return;
      setItems((prev) => {
        const { items: next, newIds } = enqueueSyntheticFixturesByName(prev, specs);
        for (const id of newIds) {
          const row = next.find((i) => i.id === id) as InternalItem | undefined;
          if (row?._file) void persistFile(id, row._file);
        }
        if (newIds.length > 0) {
          setSelectedId((cur) => cur ?? newIds.find((id) => {
            const row = next.find((i) => i.id === id);
            return row && row.status !== 'duplicate_blocked';
          }) ?? newIds[0]);
        }
        return next as InternalItem[];
      });
    },
    [persistFile],
  );

  const selected = items.find((i) => i.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) {
      setSelectedFile(null);
      return;
    }
    void resolveFile(selected).then(setSelectedFile);
  }, [fileEpoch, resolveFile, selected]);

  return {
    items,
    selected,
    selectedFile,
    selectedId,
    setSelectedId,
    addFiles,
    loadFixturesByName,
    runProcessing,
    updateItem,
    clearQueue,
  };
}
