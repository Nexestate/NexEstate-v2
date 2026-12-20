import type { AiLeaseQueueItem } from './mockProcessingPipeline';

/** One calm line for brokers — no internal policy codes. */
export function storageUserLineHe(item: Pick<AiLeaseQueueItem, 'storageStatus' | 'storageMessageHe'>): string | null {
  if (item.storageStatus === 'failed') {
    return 'עותק המסמך טרם נשמר בשרת. אפשר להמשיך בטיוטה במכשיר ולשמור שוב מאוחר יותר.';
  }
  if (item.storageStatus === 'local_only') {
    return 'המסמך נשמר במכשיר בלבד עד להשלמת שמירה בשרת.';
  }
  return null;
}