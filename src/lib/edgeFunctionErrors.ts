import { ServiceError } from './services/serviceHelpers';

/** User-safe Hebrew message for edge / network failures (no secrets). */
export function formatEdgeUserError(err: unknown, fallback = 'הפעולה נכשלה'): string {
  if (err instanceof ServiceError) {
    const msg = err.message || fallback;
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      return 'לא ניתן להגיע לשרת. בדקו חיבור לאינטרנט, או השתמשו בהעתקת הקישור / WhatsApp.';
    }
    return msg;
  }
  const message = err instanceof Error ? err.message : String(err);
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return 'לא ניתן להגיע לשרת. בדקו חיבור לאינטרנט, או השתמשו בהעתקת הקישור / WhatsApp.';
  }
  return message || fallback;
}

export function isAdminRole(role: string | undefined): boolean {
  return role === 'admin' || role === 'superadmin';
}