import { supabase } from '../supabase';
import { isDemoMode } from '../services/serviceHelpers';
import type { InvoiceQueueItem } from './invoiceQueueStore';

const BUCKET = 'ai-invoice-imports';

export type InvoiceServerSaveResult = {
  saved: boolean;
  messageHe: string;
  sourcePath?: string;
};

function objectPath(userId: string, itemId: string, fileName: string): string {
  const ext = fileName.toLowerCase().match(/\.(pdf|docx|txt|png|jpe?g|webp)$/)?.[1] ?? 'bin';
  return `${userId}/invoices/${itemId}/original.${ext}`;
}

export async function downloadInvoiceSource(userId: string, path: string, fileName: string): Promise<void> {
  if (!supabase || !userId || !path.startsWith(`${userId}/invoices/`) ||
      !/^[^/]+\/invoices\/[\w-]+\/original\.(pdf|docx|txt|png|jpe?g|webp|bin)$/.test(path)) {
    throw new Error('אין גישה לקובץ המקור.');
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error('קובץ המקור אינו זמין. בדקו את הרשאות הגישה.');
  const url = URL.createObjectURL(data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves invoice drafts to the private held bucket. Does not send files to an external AI provider. */
export async function persistInvoiceDraftToServer(input: {
  userId: string;
  item: InvoiceQueueItem;
  file?: File | null;
}): Promise<InvoiceServerSaveResult> {
  if (!input.userId || isDemoMode() || !supabase) {
    return { saved: false, messageHe: 'החשבונית נשמרה במכשיר זה בלבד.' };
  }
  let sourcePath = input.item.sourcePath;
  if (input.file) {
    const path = objectPath(input.userId, input.item.id, input.file.name);
    const { error } = await supabase.storage.from(BUCKET).upload(path, input.file, { upsert: false });
    if (error) return { saved: false, messageHe: 'המקור לא הועלה. הטיוטה נשמרה במכשיר בלבד.' };
    sourcePath = path;
  }
  const sessionPath = `${input.userId}/invoices/${input.item.id}/session.json`;
  const { error: sessionError } = await supabase.storage.from(BUCKET).upload(
    sessionPath,
    new Blob([JSON.stringify({ ...input.item, sourcePath, savedAt: new Date().toISOString() })], { type: 'application/json' }),
    { upsert: true, contentType: 'application/json' },
  );
  if (sessionError) {
    return {
      saved: false,
      sourcePath,
      messageHe: 'שמירת החשבונית בשרת עדיין לא הוחלה. הטיוטה נשארה במכשיר, ואין לשלוח אותה לספק חיצוני.',
    };
  }
  return { saved: true, sourcePath, messageHe: 'הטיוטה נשמרה באחסון הפרטי בשרת.' };
}

export async function restoreInvoiceDraftsFromServer(userId: string): Promise<InvoiceQueueItem[]> {
  if (!userId || isDemoMode() || !supabase) return [];
  const { data, error } = await supabase.storage.from(BUCKET).list(`${userId}/invoices`, { limit: 100 });
  if (error || !data) return [];
  const items: InvoiceQueueItem[] = [];
  for (const folder of data) {
    const { data: blob } = await supabase.storage.from(BUCKET).download(`${userId}/invoices/${folder.name}/session.json`);
    if (!blob) continue;
    try {
      const parsed = JSON.parse(await blob.text()) as InvoiceQueueItem;
      if (parsed?.id) items.push(parsed);
    } catch {
      /* skip broken draft */
    }
  }
  return items;
}
