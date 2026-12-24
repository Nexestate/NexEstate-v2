import { supabase } from '../supabase';
import { resolveSyntheticFixtureId } from './fixtureId';
import { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './storageGate';

export const AI_LEASE_IMPORTS_BUCKET = 'ai-lease-imports';
export const AI_LEASE_IMPORT_MAX_BYTES = 20 * 1024 * 1024;

export type AiLeaseStorageDiagCode =
  | 'skipped'
  | 'auth'
  | 'path'
  | 'mime'
  | 'size'
  | 'rls'
  | 'network'
  | 'verify'
  | 'unknown';

export type AiLeaseStorageSaveResult = {
  path: string | null;
  status: 'saved' | 'local_only' | 'failed';
  messageHe: string;
  diagCode?: AiLeaseStorageDiagCode;
};

const STORAGE_KEY_SAFE = /^[A-Za-z0-9._-]+$/;

export function sanitizeStoragePathSegment(value: string): string {
  const trimmed = value.trim();
  if (trimmed && STORAGE_KEY_SAFE.test(trimmed)) return trimmed;
  const bytes = new TextEncoder().encode(trimmed || 'x');
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') || 'x';
}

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
  return `${sanitizeStoragePathSegment(userId)}/imports/${sanitizeStoragePathSegment(queueItemId)}/${technicalStorageFileName(fileName)}`;
}

export function buildAiLeaseSessionPath(userId: string, queueItemId: string): string {
  return `${sanitizeStoragePathSegment(userId)}/imports/${sanitizeStoragePathSegment(queueItemId)}/session.json`;
}

export function isStorageObjectKeySafe(path: string): boolean {
  return path.split('/').every((part) => part.length > 0 && STORAGE_KEY_SAFE.test(part));
}

export function contentTypeFor(file: File): string {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.json')) return 'application/json';
  if (name.endsWith('.txt')) return 'text/plain';
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  return 'application/octet-stream';
}

export function classifyStorageError(raw: string | undefined, status?: number): AiLeaseStorageDiagCode {
  const message = (raw ?? '').toLowerCase();
  if (message.includes('invalid key')) return 'path';
  if (message.includes('jwt') || message.includes('not authenticated') || status === 401) return 'auth';
  if (
    message.includes('row-level security') ||
    message.includes('unauthorized') ||
    message.includes('accessdenied') ||
    message.includes('permission denied') ||
    message.includes('42501') ||
    status === 403
  ) {
    return 'rls';
  }
  if (message.includes('mime') || message.includes('content type') || message.includes('not allowed') || message.includes('invalidmime')) {
    return 'mime';
  }
  if (message.includes('payload too large') || message.includes('maximum') || message.includes('too large') || status === 413) {
    return 'size';
  }
  if (message.includes('failed to fetch') || message.includes('network')) return 'network';
  return 'unknown';
}

export function humanStorageErrorHe(raw: string | undefined, status?: number): string {
  const code = classifyStorageError(raw, status);
  if (code === 'path') return 'לא ניתן לשמור את המסמך באחסון הפרטי. נסו לשמור שוב.';
  if (code === 'auth') return 'יש להתחבר מחדש כדי לשמור את המסמך.';
  if (code === 'rls') return 'אין הרשאה לשמור את המסמך באחסון הפרטי.';
  if (code === 'mime') return 'סוג הקובץ אינו נתמך באחסון הפרטי.';
  if (code === 'size') return 'הקובץ גדול מדי לשמירה באחסון הפרטי.';
  if (code === 'network') return 'שמירת המסמך נכשלה בגלל בעיית רשת. ניתן לנסות שוב.';
  const message = (raw ?? '').toLowerCase();
  if (message.includes('duplicate') || message.includes('already exists') || message.includes('resource already')) {
    return 'המסמך כבר שמור באחסון הפרטי.';
  }
  return 'לא הצלחנו לשמור את המסמך בשרת. ניתן להמשיך בבדיקת הנתונים ולנסות לשמור שוב בהמשך.';
}

export function sanitizeStorageUserMessage(raw: string | undefined): string {
  const text = raw ?? '';
  if (!text) return 'המסמך ממתין לשמירה.';
  if (/invalid key|uuid|storage|bucket|ai-lease|\/imports\//i.test(text) || /[\u0590-\u05FF].*\.pdf/i.test(text)) {
    return 'לא הצלחנו לשמור את המסמך בשרת. ניתן להמשיך בבדיקת הנתונים ולנסות לשמור שוב בהמשך.';
  }
  return text;
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyUploadedObject(path: string, expectedSize: number, expectedHash: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).download(path);
  if (error || !data) return false;
  if (data.size !== expectedSize) return false;
  if (!expectedHash) return true;
  const actual = await sha256Hex(await data.arrayBuffer());
  return !actual || actual === expectedHash;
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
      diagCode: 'skipped',
    };
  }
  const client = supabase;
  if (!client) {
    return { path: null, status: 'failed', messageHe: 'לא ניתן לשמור את הקובץ באחסון הפרטי כרגע.', diagCode: 'auth' };
  }
  if (input.file.size > AI_LEASE_IMPORT_MAX_BYTES) {
    return { path: null, status: 'failed', messageHe: 'הקובץ גדול מדי לשמירה באחסון הפרטי.', diagCode: 'size' };
  }
  const contentType = contentTypeFor(input.file);
  if (contentType === 'image/webp' || contentType === 'application/octet-stream') {
    return {
      path: null,
      status: 'failed',
      messageHe: 'סוג הקובץ אינו נתמך באחסון הפרטי. העלו PDF, Word, PNG או JPG.',
      diagCode: 'mime',
    };
  }

  const { data: sessionData } = await client.auth.getSession();
  const sessionUserId = sessionData.session?.user.id;
  if (!sessionUserId || sessionUserId !== input.userId) {
    return { path: null, status: 'failed', messageHe: 'יש להתחבר מחדש כדי לשמור את המסמך.', diagCode: 'auth' };
  }

  const path = buildAiLeaseImportStoragePath(sessionUserId, input.queueItemId, input.file.name);
  if (!isStorageObjectKeySafe(path)) {
    return {
      path: null,
      status: 'failed',
      messageHe: 'לא ניתן לשמור את המסמך באחסון הפרטי. נסו לשמור שוב.',
      diagCode: 'path',
    };
  }

  const buffer = await input.file.arrayBuffer();
  const hash = await sha256Hex(buffer);

  if (await verifyUploadedObject(path, input.file.size, hash)) {
    return { path, status: 'saved', messageHe: 'המסמך נשמר בהצלחה.' };
  }

  const uploadOnce = async (upsert: boolean) =>
    client.storage.from(AI_LEASE_IMPORTS_BUCKET).upload(path, buffer, {
      upsert,
      contentType,
    });

  let { error } = await uploadOnce(false);
  if (error) {
    const duplicate = /already exists|duplicate|resource already/i.test(error.message ?? '');
    if (duplicate) {
      ({ error } = await uploadOnce(true));
    }
  }
  if (error) {
    if (await verifyUploadedObject(path, input.file.size, hash)) {
      return { path, status: 'saved', messageHe: 'המסמך נשמר בהצלחה.' };
    }
    const status = typeof (error as { status?: number }).status === 'number' ? (error as { status?: number }).status : undefined;
    return {
      path: null,
      status: 'failed',
      messageHe: humanStorageErrorHe(error.message, status),
      diagCode: classifyStorageError(error.message, status),
    };
  }
  const intact = await verifyUploadedObject(path, input.file.size, hash);
  if (!intact) {
    return {
      path: null,
      status: 'failed',
      messageHe: 'המסמך הועלה אך שלמות הקובץ לא אומתה. ניתן לנסות שוב בלי לאבד את הקובץ.',
      diagCode: 'verify',
    };
  }
  return { path, status: 'saved', messageHe: 'המסמך נשמר בהצלחה.' };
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
  if (!isStorageObjectKeySafe(path)) return null;
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).download(path);
  if (error || !data) return null;
  return data;
}

export async function downloadAiLeaseSessionJson(userId: string, queueItemId: string): Promise<unknown | null> {
  const path = buildAiLeaseSessionPath(userId, queueItemId);
  const blob = await downloadAiLeaseStorageFile(path);
  if (!blob) return null;
  try {
    return JSON.parse(await blob.text()) as unknown;
  } catch {
    return null;
  }
}

export async function listAiLeaseImportSessions(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).list(`${sanitizeStoragePathSegment(userId)}/imports`, {
    limit: 100,
  });
  if (error || !data) return [];
  return data.map((row) => row.name).filter(Boolean);
}
