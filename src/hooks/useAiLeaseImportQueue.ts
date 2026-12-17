import { useCallback, useRef, useState } from 'react';
import type { AiLeaseQueueItem } from '../lib/aiLease/mockProcessingPipeline';
import {
  enqueueSyntheticFixturesByName,
  enqueueUploads,
  processQueueItem,
  type SyntheticFixtureEnqueueSpec,
} from '../lib/aiLease/mockProcessingPipeline';

type InternalItem = AiLeaseQueueItem & { _file?: File };

export function useAiLeaseImportQueue() {
  const [items, setItems] = useState<InternalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const processingRef = useRef(false);

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setItems((prev) => {
      const { items: next, newIds } = enqueueUploads(prev, list);
      if (newIds.length > 0) {
        setSelectedId((cur) => cur ?? newIds.find((id) => {
          const row = next.find((i) => i.id === id);
          return row && row.status !== 'duplicate_blocked';
        }) ?? newIds[0]);
      }
      return next as InternalItem[];
    });
  }, []);

  const runProcessing = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      let snapshot: InternalItem[] = [];
      setItems((prev) => {
        snapshot = prev;
        return prev;
      });
      for (const item of snapshot) {
        if (item.status !== 'queued') continue;
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'processing', progress: 5 } : row)),
        );
        const done = await processQueueItem(item);
        setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...done } : row)));
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<AiLeaseQueueItem>) => {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, []);

  const clearQueue = useCallback(() => {
    setItems([]);
    setSelectedId(null);
  }, []);

  const loadFixturesByName = useCallback((specs: SyntheticFixtureEnqueueSpec[]) => {
    if (specs.length === 0) return;
    setItems((prev) => {
      const { items: next, newIds } = enqueueSyntheticFixturesByName(prev, specs);
      if (newIds.length > 0) {
        setSelectedId((cur) => cur ?? newIds.find((id) => {
          const row = next.find((i) => i.id === id);
          return row && row.status !== 'duplicate_blocked';
        }) ?? newIds[0]);
      }
      return next as InternalItem[];
    });
  }, []);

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