import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import { humanExtractErrorHe } from './mockProcessingPipeline';
import { isStorageObjectKeySafe, sanitizeStorageUserMessage } from './aiLeaseStorageUpload';

const PREFIX = 'nexestate-ai-lease-queue-meta:';

function key(userId: string): string {
  return `${PREFIX}${userId || 'anon'}`;
}

export function sanitizeRestoredQueueItem(item: AiLeaseQueueItem): AiLeaseQueueItem {
  const staleStorage =
    Boolean(item.storagePath && !isStorageObjectKeySafe(item.storagePath)) ||
    /invalid key/i.test(item.storageMessageHe ?? '') ||
    /invalid key/i.test(item.errorMessage ?? '');
  return {
    ...item,
    status: item.status === 'processing' ? 'queued' : item.status,
    progress: item.status === 'processing' ? 0 : item.progress,
    storagePath: item.storagePath && isStorageObjectKeySafe(item.storagePath) ? item.storagePath : undefined,
    storageStatus: staleStorage ? 'failed' : item.storageStatus,
    storageMessageHe: staleStorage
      ? 'שמירת המסמך נכשלה. ניתן לנסות שוב.'
      : item.storageMessageHe
        ? sanitizeStorageUserMessage(item.storageMessageHe)
        : item.storageMessageHe,
    errorMessage: item.errorMessage
      ? /invalid key/i.test(item.errorMessage)
        ? undefined
        : humanExtractErrorHe(item.errorMessage)
      : item.errorMessage,
    storageFailureHistory: staleStorage
      ? [...(item.storageFailureHistory ?? []), 'stale_local_storage_error']
      : item.storageFailureHistory,
    wizardStep: item.wizardStep === 3 || item.wizardStep === 4 ? item.wizardStep : item.wizardStep === 2 ? 2 : 1,
  };
}

export function saveAiLeaseQueueMeta(userId: string, items: AiLeaseQueueItem[]): void {
  const serializable = items.map((row) => {
    const { ...copy } = row as AiLeaseQueueItem & { _file?: unknown };
    delete copy._file;
    return copy;
  });
  try {
    localStorage.setItem(key(userId), JSON.stringify(serializable));
  } catch {
    /* quota — queue remains in memory */
  }
}

export function loadAiLeaseQueueMeta(userId: string): AiLeaseQueueItem[] {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AiLeaseQueueItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => sanitizeRestoredQueueItem(item));
  } catch {
    return [];
  }
}

export function clearAiLeaseQueueMeta(userId: string): void {
  localStorage.removeItem(key(userId));
}

export function fileFingerprint(file: File): string {
  return `${file.name.trim().toLowerCase()}::${file.size}::${file.lastModified}`;
}
