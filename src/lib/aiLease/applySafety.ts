import { isAiLeasePersistToDatabaseEnabled } from '../productCapabilities';

const DEMO_LEASE_ID_PREFIX = 'lease-demo-';

export function isDemoCatalogLeaseId(leaseId: string): boolean {
  return leaseId.startsWith(DEMO_LEASE_ID_PREFIX);
}

/** Always false in this wave — real lease writes require Production approval (#149). */
export function canPersistAiLeaseApply(leaseId: string | null | undefined): boolean {
  if (!leaseId) return false;
  if (!isDemoCatalogLeaseId(leaseId)) return false;
  return isAiLeasePersistToDatabaseEnabled();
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
  if (!isDemoCatalogLeaseId(leaseId)) {
    return 'כתיבה לחוזה קיים חסומה עד אישור Production.';
  }
  return null;
}