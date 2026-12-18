import type { AiLeaseQueueItem } from './mockProcessingPipeline';

const PREFIX = 'nexestate-ai-lease-queue-meta:';

function key(userId: string): string {
  return `${PREFIX}${userId || 'anon'}`;
}

export function saveAiLeaseQueueMeta(userId: string, items: AiLeaseQueueItem[]): void {
  const serializable = items.map(({ ...row }) => row);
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
    return parsed.map((item) => ({
      ...item,
      status: item.status === 'processing' ? 'queued' : item.status,
      progress: item.status === 'processing' ? 0 : item.progress,
    }));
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
