/** מגבלות סרטוני מודעה — ללא שירותי transcoding בתשלום. */

export const MARKETING_VIDEO_BUCKET = 'marketing-listing-videos';

/** ברירת מחדל שמרנית (מכוסה ע"י DB + Storage); ניתן להגדלה בפרופיל בעתיד */
export const MARKETING_VIDEO_MAX_COUNT = 3;
export const MARKETING_VIDEO_MAX_BYTES = 30 * 1024 * 1024;
/** מכסת אחסון סרטונים כוללת לחשבון (ברירת מחדל בפרופיל) */
export const MARKETING_VIDEO_ACCOUNT_MAX_BYTES = 150 * 1024 * 1024;

export const MARKETING_SIGNED_URL_TTL_SECONDS = 1800;

export const MARKETING_VIDEO_ACCEPT = 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';

const ALLOWED_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export type MarketingVideoRole = 'primary' | 'vertical' | 'horizontal' | 'tour';

export const MARKETING_VIDEO_ROLE_LABELS: Record<MarketingVideoRole, string> = {
  primary: 'סרטון ראשי',
  vertical: 'אנכי (Reels)',
  horizontal: 'אופקי',
  tour: 'סיור בנכס',
};

export function validateMarketingVideoFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_MIME.has(mime)) {
    return 'פורמט לא נתמך. העלו MP4, WebM או MOV בלבד.';
  }
  const name = file.name.toLowerCase();
  if (!mime && !/\.(mp4|webm|mov)$/.test(name)) {
    return 'פורמט לא נתמך. העלו MP4, WebM או MOV בלבד.';
  }
  if (file.size > MARKETING_VIDEO_MAX_BYTES) {
    return `הקובץ גדול מדי (מקסימום ${Math.round(MARKETING_VIDEO_MAX_BYTES / (1024 * 1024))}MB).`;
  }
  if (file.size < 1024) {
    return 'הקובץ קטן מדי או פגום.';
  }
  return null;
}