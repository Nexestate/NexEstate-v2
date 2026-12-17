import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearAllAiLeaseQueueFiles,
  deleteAiLeaseQueueFile,
  loadAiLeaseQueueFile,
  saveAiLeaseQueueFile,
} from '../lib/aiLease/localQueueFileStore';
import type { AiLeaseQueueItem } from '../lib/aiLease/mockProcessingPipeline';
import {
  enqueueSyntheticFixturesByName,
  enqueueUploads,
  processQueueItem,
  type SyntheticFixtureEnqueueSpec,
} from '../lib/aiLease/mockProcessingPipeline';

type InternalItem = AiLeaseQueueItem & { _file?: File };
const memoryFiles = new Map<string, File>();

export function useAiLeaseImportQueue(userId?: string | null) {
  const [items, setItems] = useState<InternalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const processingRef = useRef(false);
  const itemsRef = useRef<InternalItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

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
    setItems([]);
    setSelectedId(null);
  }, [items]);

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

  return {
    items,
    selected,
    selectedId,
    setSelectedId,
    addFiles,
    loadFixturesByName,
    runProcessing,
    updateItem,
    clearQueue,
  };
}