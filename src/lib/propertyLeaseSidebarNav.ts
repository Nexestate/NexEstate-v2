import { canAccessAiLeaseImport } from './roles';
import type { UserRole } from '../types';
import { propertyLeasesHref, propertySigningHref } from './propertyNav';

export type PropertyLeaseSidebarKey =
  | 'all'
  | 'new_lease'
  | 'import'
  | 'drafts'
  | 'annex'
  | 'signing';

export const PROPERTY_LEASE_SIDEBAR_ITEMS: Array<{
  key: PropertyLeaseSidebarKey;
  label: string;
  aiImportOnly?: boolean;
}> = [
  { key: 'all', label: 'כל החוזים' },
  { key: 'new_lease', label: 'חוזה חדש' },
  { key: 'import', label: 'ייבוא חוזה חכם', aiImportOnly: true },
  { key: 'drafts', label: 'טיוטות חוזים' },
  { key: 'annex', label: 'נספחים והארכות', aiImportOnly: true },
  { key: 'signing', label: 'הסכמי חתימה' },
];

export function propertyLeaseSidebarHref(propertyId: string, key: PropertyLeaseSidebarKey): string {
  switch (key) {
    case 'all':
      return propertyLeasesHref(propertyId);
    case 'new_lease':
      return `/broker/leases?property=${encodeURIComponent(propertyId)}&action=new`;
    case 'import':
      return `/broker/lease-import?property=${encodeURIComponent(propertyId)}`;
    case 'drafts':
      return `/broker/lease-drafts?property=${encodeURIComponent(propertyId)}`;
    case 'annex':
      return `/broker/lease-import?property=${encodeURIComponent(propertyId)}&intent=annex`;
    case 'signing':
      return propertySigningHref(propertyId);
    default:
      return propertyLeasesHref(propertyId);
  }
}

export function isPropertyLeaseSidebarActive(
  pathname: string,
  search: string,
  propertyId: string,
  key: PropertyLeaseSidebarKey,
): boolean {
  const params = new URLSearchParams(search);
  const prop = params.get('property');

  if (key === 'all') {
    return (
      pathname === `/broker/properties/${propertyId}` &&
      (params.get('tab') === 'leases' || (params.get('tab') === 'tenants' && params.get('list') === 'leases')) &&
      !params.get('intent')
    );
  }
  if (key === 'import') {
    return pathname === '/broker/lease-import' && prop === propertyId && params.get('intent') !== 'annex';
  }
  if (key === 'annex') {
    return (
      (pathname === '/broker/lease-import' && prop === propertyId && params.get('intent') === 'annex') ||
      Boolean(params.get('annexFor') && prop === propertyId)
    );
  }
  if (key === 'drafts') {
    return pathname === '/broker/lease-drafts' && prop === propertyId;
  }
  if (key === 'signing') {
    return pathname === `/broker/properties/${propertyId}` && params.get('tab') === 'signing';
  }
  if (key === 'new_lease') {
    return pathname === '/broker/leases' && prop === propertyId && params.get('action') === 'new';
  }
  return false;
}

export function isAnyPropertyLeaseNavActive(pathname: string, search: string, propertyId: string): boolean {
  return PROPERTY_LEASE_SIDEBAR_ITEMS.some((item) =>
    isPropertyLeaseSidebarActive(pathname, search, propertyId, item.key),
  );
}

export function filterLeaseSidebarItems(role?: UserRole | null) {
  return PROPERTY_LEASE_SIDEBAR_ITEMS.filter((item) => {
    if (item.aiImportOnly && role && !canAccessAiLeaseImport(role)) return false;
    return true;
  });
}