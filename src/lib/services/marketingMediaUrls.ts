import { MARKETING_VIDEO_BUCKET } from '../marketingVideoRules';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

const IMAGE_BUCKET = 'marketing-listing-images';

export async function resolveMarketingStorageUrl(
  storagePath: string,
  bucket: typeof MARKETING_VIDEO_BUCKET | typeof IMAGE_BUCKET | string,
  expiresIn = 3600,
): Promise<string> {
  if (!storagePath) return '';
  if (storagePath.startsWith('http')) return storagePath;
  if (isDemoMode()) return storagePath;
  const client = requireSupabase();
  const { data, error } = await client.storage.from(bucket).createSignedUrl(storagePath, expiresIn);
  throwIfError(error);
  return data?.signedUrl ?? '';
}

export function resolveMarketingStorageUrlSyncFallback(storagePath: string, bucket: string): string {
  if (storagePath.startsWith('http')) return storagePath;
  if (isDemoMode()) return storagePath;
  const client = requireSupabase();
  const { data } = client.storage.from(bucket).getPublicUrl(storagePath);
  return data.publicUrl;
}