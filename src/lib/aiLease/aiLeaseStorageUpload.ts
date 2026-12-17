import { supabase } from '../supabase';
import { resolveSyntheticFixtureId } from './fixtureId';
import { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './storageGate';
export const AI_LEASE_IMPORTS_BUCKET = 'ai-lease-imports';
export function buildAiLeaseImportStoragePath(userId: string, queueItemId: string, fileName: string): string {
  const safeName = fileName.replace(/[/\\]+/g, '_').replace(/\.\./g, '_');
  return `${userId}/imports/${queueItemId}/${safeName}`;
}
export async function maybeUploadAiLeaseImportFile(input: { userId: string | null | undefined; queueItemId: string; file: File }): Promise<string | null> {
  const synthetic = resolveSyntheticFixtureId(input.file.name) != null;
  if (!shouldUploadAiLeaseImportToStorage({ storageFlagEnabled: isAiLeaseStorageUploadEnabled(), isAuthenticated: Boolean(input.userId), isSyntheticFixtureFileName: synthetic }) || !input.userId) return null;
  if (!supabase) return null;
  const path = buildAiLeaseImportStoragePath(input.userId, input.queueItemId, input.file.name);
  const { error } = await supabase.storage.from(AI_LEASE_IMPORTS_BUCKET).upload(path, input.file, { upsert: false, contentType: input.file.type || 'application/octet-stream' });
  if (error) { console.warn('[ai-lease] storage upload skipped:', error.message); return null; }
  return path;
}
