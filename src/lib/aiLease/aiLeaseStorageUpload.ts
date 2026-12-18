import { supabase } from '../supabase';
import { resolveSyntheticFixtureId } from './fixtureId';
import { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './storageGate';

export const AI_LEASE_IMPORTS_BUCKET = 'ai-lease-imports';

export type AiLeaseStorageSaveResult = {
  path: string | null;
  status: 'saved' | 'local_only' | 'failed';
  messageHe: string;
};

const STORAGE_KEY_SAFE = /^[A-Za-z0-9._-]+$/;

export function technicalStorageFileName(fileName: string): string {
  const lower = fileName.trim().toLowerCase();
  const ext = lower.endsWith('.pdf')
    ? 'pdf'
    : lower.endsWith('.docx')
      ? 'docx'
      : lower.endsWith('.json')
        ? 'json'
        : lower.endsWith('.txt')
          ? 'txt'
          : lower.endsWith('.png')
            ? 'png'
            : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? 'jpg'
              : lower.endsWith('.webp')
                ? 'webp'
                : 'bin';
  return `original.${ext}`;
}

export function buildAiLeaseImportStoragePath(userId: string, queueItemId: string, fileName: string): string {
  return `${userId}/imports/${queueItemId}/${technicalStorageFileName(fileName)}`;
}

export function buildAiLeaseSessionPath(userId: string, queueItemId: string): string {
  return `${userId}/imports/${queueItemId}/session.json`;
}

export function isStorageObjectKeySafe(path: string): boolean {
  return path.split('/').every((part) => part.length > 0 && STORAGE_KEY_SAFE.test(part));
}

function contentTypeFor(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.json')) return 'application/json';
  if (name.endsWith('.txt')) return 'text/plain';
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

export function humanStorageErrorHe(raw: string | undefined): string {
  const message = (raw ?? '').toLowerCase();
  if (message.includes('invalid key') || message.includes('invalid')) {
    return 'לא ניתן לשמור את המסמך באחסון הפרטי. נסו שוב בלי לשנות את הקובץ.';
  }
  if (message.includes('duplicate') || message.includes('already exists') || message.includes('resource already')) {
    return 'המסמך כבר שמור באחסון הפרטי.';
  }
  if (message.includes('payload too large') || message.includes('maximum') || message.includes('size')) {
    return 'הקובץ גדול מדי לשמירה באחסון הפרטי.';
  }
  if (message.includes('mime') || message.includes('content type') || message.includes('not allowed')) {
    return 'סוג הקובץ אינו נתמך באחסון הפרטי.';
  }
  if (message.includes('row-level security') || message.includes('unauthorized') || message.includes('403')) {
    return 'אין הרשאה לשמור את המסמך באחסון הפרטי.';
  }
  return 'שמירת המסמך המקורי נכשלה. הקובץ נשאר במכשיר ואפשר לנסות שוב.';
}

async function verifyUploadedObject(path: string, expectedSize: number): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).download(path);
  if (error || !data) return false;
  return data.size === expectedSize;
}

export async function maybeUploadAiLeaseImportFile(input: {
  userId: string | null | undefined;
  queueItemId: string;
  file: File;
}): Promise<AiLeaseStorageSaveResult> {
  const synthetic = resolveSyntheticFixtureId(input.file.name) != null;
  if (
    !shouldUploadAiLeaseImportToStorage({
      storageFlagEnabled: isAiLeaseStorageUploadEnabled(),
      isAuthenticated: Boolean(input.userId),
      isSyntheticFixtureFileName: synthetic,
    }) ||
    !input.userId
  ) {
    return {
      path: null,
      status: 'local_only',
      messageHe: 'הקובץ נשמר במכשיר זה בלבד. הוא לא נשמר באחסון הפרטי.',
    };
  }
  if (!supabase) {
    return { path: null, status: 'failed', messageHe: 'לא ניתן לשמור את הקובץ באחסון הפרטי כרגע.' };
  }
  const contentType = contentTypeFor(input.file);
  if (contentType === 'image/webp') {
    return {
      path: null,
      status: 'failed',
      messageHe: 'קובץ WEBP אינו נתמך באחסון הפרטי. העלו PDF, Word, PNG או JPG.',
    };
  }
  const path = buildAiLeaseImportStoragePath(input.userId, input.queueItemId, input.file.name);
  if (!isStorageObjectKeySafe(path)) {
    return {
      path: null,
      status: 'failed',
      messageHe: 'לא ניתן לשמור את המסמך באחסון הפרטי. נסו שוב בלי לשנות את הקובץ.',
    };
  }

  if (await verifyUploadedObject(path, input.file.size)) {
    return { path, status: 'saved', messageHe: 'המסמך המקורי כבר שמור באחסון פרטי.' };
  }

  const { error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).upload(path, input.file, {
    upsert: true,
    contentType,
  });
  if (error) {
    if (await verifyUploadedObject(path, input.file.size)) {
      return { path, status: 'saved', messageHe: 'המסמך המקורי כבר שמור באחסון פרטי.' };
    }
    return {
      path: null,
      status: 'failed',
      messageHe: humanStorageErrorHe(error.message),
    };
  }
  const intact = await verifyUploadedObject(path, input.file.size);
  if (!intact) {
    return {
      path: null,
      status: 'failed',
      messageHe: 'המסמך הועלה אך שלמות הקובץ לא אומתה. אפשר לנסות שוב בלי לאבד את הקובץ.',
    };
  }
  return { path, status: 'saved', messageHe: 'המסמך המקורי נשמר באחסון פרטי.' };
}

export async function uploadAiLeaseSessionJson(input: {
  userId: string;
  queueItemId: string;
  payload: unknown;
}): Promise<boolean> {
  if (!supabase || !isAiLeaseStorageUploadEnabled()) return false;
  const path = buildAiLeaseSessionPath(input.userId, input.queueItemId);
  const body = new Blob([JSON.stringify(input.payload)], { type: 'application/json' });
  const { error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).upload(path, body, {
    upsert: true,
    contentType: 'application/json',
  });
  return !error;
}

export async function downloadAiLeaseStorageFile(path: string): Promise<Blob | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).download(path);
  if (error || !data) return null;
  return data;
}

export async function listAiLeaseImportSessions(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).list(`${userId}/imports`, {
    limit: 100,
  });
  if (error || !data) return [];
  return data.map((row) => row.name).filter(Boolean);
}
