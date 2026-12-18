import { supabase } from '../supabase';
import { resolveSyntheticFixtureId } from './fixtureId';
import { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './storageGate';

export const AI_LEASE_IMPORTS_BUCKET = 'ai-lease-imports';

export type AiLeaseStorageSaveResult = {
  path: string | null;
  status: 'saved' | 'local_only' | 'failed';
  messageHe: string;
};

export function buildAiLeaseImportStoragePath(userId: string, queueItemId: string, fileName: string): string {
  const safeName = fileName.replace(/[/\\]+/g, '_').replace(/\.\./g, '_');
  return `${userId}/imports/${queueItemId}/${safeName}`;
}

export function buildAiLeaseSessionPath(userId: string, queueItemId: string): string {
  return `${userId}/imports/${queueItemId}/session.json`;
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
  const { error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).upload(path, input.file, {
    upsert: false,
    contentType,
  });
  if (error) {
    return {
      path: null,
      status: 'failed',
      messageHe: `שמירת המסמך המקורי נכשלה: ${error.message}`,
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
