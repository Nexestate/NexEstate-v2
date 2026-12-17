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

/** Local preview apply is limited to demo catalog leases only. */
export function canPreviewApplyToLease(leaseId: string | null | undefined): boolean {
  if (!leaseId) return false;
  return isDemoCatalogLeaseId(leaseId);
}

export function applyBlockedReasonHe(leaseId: string | null | undefined): string | null {
  if (!leaseId) return 'לא נבחר חוזה להתאמה';
  if (!isDemoCatalogLeaseId(leaseId)) {
    return 'חוזה שאינו מקטלוג הדמו — יישום חסום עד אישור Production';
  }
  if (!isAiLeasePersistToDatabaseEnabled()) {
    return 'שלב פיילוט — תצוגה מקדימה בלבד, ללא כתיבה ל-DB';
  }
  return null;
}