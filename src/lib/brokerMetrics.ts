import { daysUntilDate, activeLeases } from './brokerDashboardInsights';
import { tenantMatchesProperty } from './tenantListAggregation';
import type { Lease, Tenant } from '../types/domain';

/** חלון «לטיפול»: חוזה פעיל שפג או יפוג בתוך N ימים (כולל עבר). */
export const LEASE_ATTENTION_WINDOW_DAYS = 90;

export function leasesRequiringAttention(leases: Lease[], propertyId?: string): Lease[] {
  let list = activeLeases(leases);
  if (propertyId) list = list.filter((l) => l.property_id === propertyId);
  return list.filter((l) => {
    const d = daysUntilDate(l.end_date);
    return d <= LEASE_ATTENTION_WINDOW_DAYS && d >= -LEASE_ATTENTION_WINDOW_DAYS;
  });
}

/** חוזים שעדיין לא פגו ומסתיימים בתוך N ימים (לתצוגה עתידית בלבד). */
export function leasesEndingInFuture(
  leases: Lease[],
  withinDays: number,
  propertyId?: string,
): Lease[] {
  let list = activeLeases(leases);
  if (propertyId) list = list.filter((l) => l.property_id === propertyId);
  return list.filter((l) => {
    const d = daysUntilDate(l.end_date);
    return d >= 0 && d <= withinDays;
  });
}

/** חוזה פעיל שתאריך הסיום שלו עבר — נשאר פתוח עד החלטה עסקית. */
export function leasesExpiredStillActive(leases: Lease[], propertyId?: string): Lease[] {
  let list = activeLeases(leases);
  if (propertyId) list = list.filter((l) => l.property_id === propertyId);
  return list.filter((l) => daysUntilDate(l.end_date) < 0);
}

/** רשימת דשבורד: כל החוזים שפגו + חוזים שמסתיימים בחלון, בלי חיתוך מונה. */
export function leasesForDashboardAttention(leases: Lease[], propertyId?: string): Lease[] {
  const expired = leasesExpiredStillActive(leases, propertyId);
  const endingSoon = leasesEndingInFuture(leases, LEASE_ATTENTION_WINDOW_DAYS, propertyId);
  const seen = new Set<string>();
  const merged: Lease[] = [];
  for (const lease of [...expired, ...endingSoon]) {
    if (seen.has(lease.id)) continue;
    seen.add(lease.id);
    merged.push(lease);
  }
  return merged.sort((a, b) => a.end_date.localeCompare(b.end_date));
}

/** שוכרים עם לפחות חוזה פעיל אחד (מזהה ייחודי) — מקור אמת ל-KPI גלובלי. */
export function countUniqueTenantsWithActiveLease(leases: Lease[], propertyId?: string): number {
  let list = activeLeases(leases);
  if (propertyId) list = list.filter((l) => l.property_id === propertyId);
  return new Set(list.map((l) => l.tenant_id).filter(Boolean)).size;
}

/** רשומות שוכר במאגר עם סטטוס active/ending (עשוי לכלול שוכר ללא חוזה פעיל). */
export function countTenantRecordsActiveOrEnding(tenants: Tenant[], propertyId?: string): number {
  return tenants.filter(
    (t) =>
      (t.status === 'active' || t.status === 'ending') && tenantMatchesProperty(t, propertyId),
  ).length;
}

export type ActiveTenantMetric = {
  /** מומלץ לתצוגת KPI */
  withActiveLease: number;
  /** רשומות CRM */
  recordsActiveOrEnding: number;
  mismatch: boolean;
};

export function activeTenantMetric(
  tenants: Tenant[],
  leases: Lease[],
  propertyId?: string,
): ActiveTenantMetric {
  const withActiveLease = countUniqueTenantsWithActiveLease(leases, propertyId);
  const recordsActiveOrEnding = countTenantRecordsActiveOrEnding(tenants, propertyId);
  return {
    withActiveLease,
    recordsActiveOrEnding,
    mismatch: withActiveLease !== recordsActiveOrEnding,
  };
}

export type LeaseTermVisual = 'ok' | 'ending_soon' | 'expired_open';

export function leaseTermVisual(lease: Pick<Lease, 'end_date' | 'is_active'>): LeaseTermVisual {
  if (!lease.is_active) return 'ok';
  const d = daysUntilDate(lease.end_date);
  if (d < 0) return 'expired_open';
  if (d <= LEASE_ATTENTION_WINDOW_DAYS) return 'ending_soon';
  return 'ok';
}