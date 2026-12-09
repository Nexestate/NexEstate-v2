import { isFinanceLedgerEnabled } from './productCapabilities';
import { isDemoMode } from './services/serviceHelpers';

/** Production renewal writes require deployed RPC (separate draft PR / migration). */
export function isLeaseRenewalWriteEnabled(): boolean {
  if (import.meta.env.VITE_ENABLE_LEASE_RENEWAL === 'true') return true;
  if (import.meta.env.DEV && isDemoMode()) return true;
  return false;
}

/**
 * Finance ledger + app-layer renewal compensation is not one DB transaction.
 * Allow combined path only when explicitly enabled (local/staging with atomic RPC planned).
 */
export function isRenewalFinanceCombinedAllowed(): boolean {
  if (!isFinanceLedgerEnabled()) return true;
  return import.meta.env.VITE_ENABLE_LEASE_RENEWAL_ATOMIC === 'true';
}

export const LEASE_RENEWAL_DISABLED_MESSAGE =
  'חידוש חוזה אוטומטי מושבת בפרודקשן עד לפריסת פונקציית RPC אטומית. ניתן ליצור חוזה חדש דרך «הוסף מהיר» ולסגור את הקודם ידנית.';

export const RENEWAL_FINANCE_COMBINED_BLOCKED_MESSAGE =
  'חידוש עם העתקת תנאים פיננסיים חסום עד לפריסת RPC אטומי (חוזה + תנאים). צור חוזה חדש ידנית או השבת את מודול הכספים לבדיקה.';