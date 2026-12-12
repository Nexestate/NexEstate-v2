export function unitDetailUrl(propertyId: string, unitId: string): string {
  return `/broker/properties/${propertyId}?tab=units&open=${unitId}`;
}

export function tenantPaymentsHref(tenantId: string, propertyId?: string): string {
  const params = new URLSearchParams({ tenant: tenantId });
  if (propertyId) params.set('property', propertyId);
  return `/broker/payments?${params.toString()}`;
}

export const unitDetailHref = unitDetailUrl;

export function propertyTenantsHref(
  propertyId: string,
  options?: { attention?: 'docs' },
): string {
  const params = new URLSearchParams({ tab: 'tenants' });
  if (options?.attention) params.set('attention', options.attention);
  return `/broker/properties/${propertyId}?${params.toString()}`;
}

export function propertyLeasesHref(
  propertyId: string,
  options?: { attention?: 'renewal' },
): string {
  const params = new URLSearchParams({ tab: 'leases' });
  if (options?.attention) params.set('attention', options.attention);
  return `/broker/properties/${propertyId}?${params.toString()}`;
}

export function tenantsPageUrl(options?: {
  property?: string;
  tab?: 'tenants' | 'leases';
  attention?: 'renewal' | 'docs';
}): string {
  if (options?.property) {
    if (options.tab === 'leases' || options.attention === 'renewal') {
      return propertyLeasesHref(options.property, { attention: options.attention === 'renewal' ? 'renewal' : undefined });
    }
    return propertyTenantsHref(options.property, {
      attention: options.attention === 'docs' ? 'docs' : undefined,
    });
  }
  return '/broker/tenants';
}

export function propertyLeasesAttentionHref(propertyId: string): string {
  return propertyLeasesHref(propertyId, { attention: 'renewal' });
}

/** CRM-wide brokerage signing links (no property scope). */
export function crmSigningAgreementsHref(): string {
  return '/broker/agreements';
}

export function propertySigningHref(propertyId: string): string {
  return `/broker/properties/${propertyId}?tab=signing`;
}

export type PropertySubNavSection =
  | 'overview'
  | 'units'
  | 'tenants'
  | 'leases'
  | 'payments'
  | 'documents'
  | 'signing'
  | 'tasks'
  | 'activity'
  | 'maintenance';

const SECONDARY_SECTIONS = new Set<PropertySubNavSection>(['activity', 'maintenance', 'tasks']);

export function propertySubNavUrl(section: PropertySubNavSection, propertyId: string): string {
  if (section === 'overview') return `/broker/properties/${propertyId}`;
  if (section === 'units') return `/broker/properties/${propertyId}?tab=units`;
  if (section === 'tenants') return `/broker/properties/${propertyId}?tab=tenants`;
  if (section === 'leases') return `/broker/properties/${propertyId}?tab=leases`;
  if (section === 'payments') return `/broker/properties/${propertyId}?tab=payments`;
  if (section === 'documents') return `/broker/properties/${propertyId}?tab=documents`;
  if (section === 'signing') return propertySigningHref(propertyId);
  if (section === 'tasks') return `/broker/properties/${propertyId}?tab=tasks`;
  return `/broker/properties/${propertyId}?tab=${section}`;
}

export function propertyNavHref(propertyId: string, section: PropertySubNavSection): string {
  return propertySubNavUrl(section, propertyId);
}

export function isPropertySubNavActive(
  pathname: string,
  search: string,
  to: string,
  end?: boolean,
): boolean {
  const [itemPath, itemSearch] = to.split('?');
  const itemParams = new URLSearchParams(itemSearch ?? '');
  const currentParams = new URLSearchParams(search);
  const itemTab = itemParams.get('tab');

  if (itemTab === 'units') {
    return pathname === itemPath && currentParams.get('tab') === 'units';
  }

  if (itemTab === 'tenants') {
    return pathname === itemPath && currentParams.get('tab') === 'tenants' && !currentParams.get('list');
  }

  if (itemTab === 'leases') {
    return (
      pathname === itemPath &&
      (currentParams.get('tab') === 'leases' ||
        (currentParams.get('tab') === 'tenants' && currentParams.get('list') === 'leases'))
    );
  }

  if (itemTab === 'payments' || itemTab === 'documents' || itemTab === 'signing' || itemTab === 'tasks') {
    return pathname === itemPath && currentParams.get('tab') === itemTab;
  }

  if (itemTab && SECONDARY_SECTIONS.has(itemTab as PropertySubNavSection)) {
    return pathname === itemPath && currentParams.get('tab') === itemTab;
  }

  if (itemPath.startsWith('/broker/properties/') && !itemTab) {
    return pathname === itemPath && !currentParams.get('tab');
  }

  if (itemPath === '/broker/units' && itemParams.get('property')) {
    const property = itemParams.get('property');
    const currentProperty = currentParams.get('property');
    return pathname === itemPath && property === currentProperty;
  }

  if (itemSearch && !itemParams.get('property')) {
    const expected = new URLSearchParams(itemSearch);
    if (expected.get('tab')) {
      return pathname === itemPath && currentParams.get('tab') === expected.get('tab');
    }
  }

  if (end) return pathname === itemPath;
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

export const isPropertyNavActive = isPropertySubNavActive;

export const PROPERTY_PRIMARY_SUBNAV: PropertySubNavSection[] = [
  'overview',
  'units',
  'tenants',
  'leases',
  'payments',
  'documents',
];

export const PROPERTY_MORE_SUBNAV: PropertySubNavSection[] = ['signing', 'maintenance', 'activity', 'tasks'];