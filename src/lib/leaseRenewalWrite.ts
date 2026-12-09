import { isDemoMode } from './services/serviceHelpers';

/** Production renewal writes require deployed RPC (separate draft PR / migration). */
export function isLeaseRenewalWriteEnabled(): boolean {
  if (import.meta.env.VITE_ENABLE_LEASE_RENEWAL === 'true') return true;
  if (import.meta.env.DEV && isDemoMode()) return true;
  return false;
}

/** Local / staging: use renew_lease_atomic RPC after draft migration applied. */
export function isRenewLeaseRpcEnabled(): boolean {
  return import.meta.env.VITE_USE_RENEW_LEASE_RPC === 'true';
}

export const LEASE_RENEWAL_DISABLED_MESSAGE =
  'חידוש חוזה אוטומטי מושבת בפרודקשן עד לפריסת פונקציית RPC אטומית. ניתן ליצור חוזה חדש דרך «הוסף מהיר» ולסגור את הקודם ידנית.';