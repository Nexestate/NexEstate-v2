import type { InvoiceExtraction } from './parseInvoiceText';

export type InvoiceQueueItem = {
  id: string;
  fileName: string;
  status: 'ready' | 'approved' | 'rejected' | 'error';
  extraction?: InvoiceExtraction;
  error?: string;
  expenseCategory?: string | null;
  propertyHint?: string | null;
  unitHint?: string | null;
  vendorHint?: string | null;
  savedAt?: string;
  expensePosted?: boolean;
  sourcePath?: string;
  contentHash?: string;
};

const PREFIX = 'nexestate-ai-invoice-queue:';
const memoryStore = new Map<string, string>();

function key(userId: string): string {
  return `${PREFIX}${userId || 'anon'}`;
}

function kvGet(storageKey: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(storageKey);
  } catch {
    /* fall through */
  }
  return memoryStore.get(storageKey) ?? null;
}

function kvSet(storageKey: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(storageKey, value);
      return;
    }
  } catch {
    /* fall through */
  }
  memoryStore.set(storageKey, value);
}

export function loadInvoiceQueue(userId: string): InvoiceQueueItem[] {
  try {
    const raw = kvGet(key(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InvoiceQueueItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInvoiceQueue(userId: string, items: InvoiceQueueItem[]): void {
  try {
    kvSet(key(userId), JSON.stringify(items));
  } catch {
    /* quota — keep in memory */
  }
}

export function clearInvoiceQueueForTests(userId: string): void {
  memoryStore.delete(key(userId));
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key(userId));
  } catch {
    /* ignore */
  }
}

export function assignInvoiceDraft(
  item: InvoiceQueueItem,
  input: {
    expenseCategory?: string | null;
    propertyHint?: string | null;
    unitHint?: string | null;
    vendorHint?: string | null;
  },
): InvoiceQueueItem {
  return {
    ...item,
    expenseCategory: input.expenseCategory ?? item.expenseCategory ?? null,
    propertyHint: input.propertyHint ?? item.propertyHint ?? null,
    unitHint: input.propertyHint !== undefined && input.propertyHint !== item.propertyHint
      ? null
      : input.unitHint ?? item.unitHint ?? null,
    vendorHint: input.vendorHint ?? item.vendorHint ?? null,
    savedAt: new Date().toISOString(),
  };
}
