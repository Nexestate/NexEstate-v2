import type { AiLeaseQueueItem } from './mockProcessingPipeline';

type StorageFields = Pick<AiLeaseQueueItem, 'storageStatus' | 'storageMessageHe'>;

/** One calm line for brokers — no internal policy codes. */
export function storageUserLineHe(item: StorageFields): string | null {
  if (item.storageStatus === 'failed') return 'המסמך עדיין לא נשמר בשרת.';
  if (item.storageStatus === 'local_only') return 'המסמך נשמר במכשיר בלבד עד להשלמת שמירה בשרת.';
  return null;
}

export type StorageNotice = { titleHe: string; bodyHe: string; localHe: string };

/**
 * Failure notice for the review steps. The local-copy sentence depends on a verified browser copy:
 * claiming "saved on this device" without one would hide a real risk of losing the document.
 */
export function storageFailureNoticeHe(item: StorageFields, localCopyVerified: boolean): StorageNotice | null {
  if (item.storageStatus !== 'failed') return null;
  return {
    titleHe: 'לא הצלחנו לשמור את המסמך בחשבון שלך.',
    bodyHe: 'אפשר להמשיך בבדיקת הנתונים. המסמך עדיין לא נשמר בשרת.',
    localHe: localCopyVerified
      ? 'עותק של הקובץ שמור בדפדפן הזה בלבד. הוא לא יהיה זמין ממכשיר אחר, ועלול להימחק אם ינוקו נתוני הדפדפן.'
      : 'הקובץ אינו שמור במכשיר. אם החלון ייסגר, יהיה צורך להעלות אותו שוב.',
  };
}
