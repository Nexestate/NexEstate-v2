import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';

const DEMO_LEASE_ID_PREFIX = 'lease-demo-';

export function isDemoCatalogLeaseId(leaseId: string): boolean {
  return leaseId.startsWith(DEMO_LEASE_ID_PREFIX);
}

/** Real lease writes stay behind the persist flag. Existing catalog IDs are allowed only when the flag is on. */
export function canPersistAiLeaseApply(leaseId: string | null | undefined): boolean {
  if (!isAiLeasePersistToDatabaseEnabled()) return false;
  return Boolean(leaseId);
}

/** Local preview is allowed for matched leases; DB persist stays blocked. */
export function canPreviewApplyToLease(leaseId: string | null | undefined): boolean {
  return Boolean(leaseId);
}

export function applyBlockedReasonHe(leaseId: string | null | undefined): string | null {
  if (!leaseId) return 'לא נבחר חוזה להתאמה';
  if (!isAiLeasePersistToDatabaseEnabled()) {
    return 'אישור אנושי נשמר במסך בלבד — החוזים הקיימים לא משתנים בלי אישור נפרד לכתיבה.';
  }
  return null;
}