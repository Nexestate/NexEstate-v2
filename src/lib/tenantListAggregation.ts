import type { Tenant } from '../types/domain';

/** Property scope for tenant list (supports multi-property tenants). */
export function tenantMatchesProperty(tenant: Tenant, propertyId?: string): boolean {
  if (!propertyId) return true;
  if (tenant.property_ids?.includes(propertyId)) return true;
  return tenant.property_id === propertyId;
}

export function countTenantsForProperty(tenants: Tenant[], propertyId?: string): number {
  if (!propertyId) return tenants.length;
  return tenants.filter((t) => tenantMatchesProperty(t, propertyId)).length;
}

export function formatTenantPropertyLabel(tenant: Tenant): string | undefined {
  if (tenant.property_titles?.length) {
    return [...new Set(tenant.property_titles)].join(' · ');
  }
  return tenant.property_title;
}

export function isSyntheticTenantId(id: string): boolean {
  return id.startsWith('__unit__');
}