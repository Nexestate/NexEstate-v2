import type { ManagedPropertySidebarItem } from './services/brokerStatsService';
import {
  propertyNavHref,
  propertySigningHref,
  propertySubNavUrl,
  type PropertySubNavSection,
} from './propertyNav';

/** Primary links under each property in the sidebar (matches PropertySubNav). */
export const PROPERTY_SIDEBAR_PRIMARY: PropertySubNavSection[] = [
  'overview',
  'units',
  'tenants',
  'leases',
  'payments',
  'documents',
  'maintenance',
];

export const PROPERTY_SIDEBAR_MORE: PropertySubNavSection[] = ['signing', 'activity', 'tasks'];

export const PROPERTY_SIDEBAR_LABELS: Record<PropertySubNavSection, string> = {
  overview: 'סקירה',
  units: 'יחידות',
  tenants: 'שוכרים',
  leases: 'חוזים',
  payments: 'תשלומים',
  documents: 'מסמכים',
  signing: 'מסמכים לחתימה',
  maintenance: 'תחזוקה',
  activity: 'פעילות',
  tasks: 'משימות',
};

export function propertySidebarHref(propertyId: string, section: PropertySubNavSection): string {
  return propertySubNavUrl(section, propertyId);
}

export function propertyAgreementsSidebarHref(propertyId: string): string {
  return propertySigningHref(propertyId);
}

export function sidebarCountForSection(
  prop: ManagedPropertySidebarItem,
  section: PropertySubNavSection,
): number | undefined {
  if (section === 'units') return prop.totalUnits;
  if (section === 'tenants') return prop.tenantCount;
  if (section === 'leases') return prop.leaseCount;
  if (section === 'payments') return prop.paymentCount;
  return undefined;
}

export { propertyNavHref };