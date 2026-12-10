import { resolveMarketingStorageUrl } from './marketingMediaUrls';
import { isDemoMode } from './serviceHelpers';

export const BROKER_PUBLIC_MEDIA_BUCKET = 'broker-public-media';

export async function resolveBrokerPublicMediaUrl(storagePath: string | null): Promise<string | null> {
  if (!storagePath) return null;
  if (isDemoMode()) return storagePath;
  return resolveMarketingStorageUrl(storagePath, BROKER_PUBLIC_MEDIA_BUCKET, 1800);
}