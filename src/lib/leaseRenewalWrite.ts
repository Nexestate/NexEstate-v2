import { isDemoMode } from './services/serviceHelpers';

/** Production renewal writes require deployed RPC — see supabase/migrations prep. */
export function isLeaseRenewalWriteEnabled(): boolean {
  if (isDemoMode()) return true;
  return import.meta.env.VITE_ENABLE_LEASE_RENEWAL === 'true';
}

export const LEASE_RENEWAL_DISABLED_MESSAGE =
  'חידוש חוזה אוטומטי מושבת בפרודקשן עד לפריסת פונקציית RPC אטומית. ניתן ליצור חוזה חדש דרך «הוסף מהיר» ולסגור את הקודם ידנית.';