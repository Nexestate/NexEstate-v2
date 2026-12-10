import { resolveManagedMeta, type ManagedPropertyMeta } from './managedPropertyMeta';

/** נכס שנוצר מאשף שיווק בלבד — לא מופיע בניהול תפעולי. */
export function marketingStandaloneMeta(): ManagedPropertyMeta {
  return {
    marketingStatus: 'planned',
    managementStatus: 'inactive',
    operationalStatus: 'marketing_only',
    portfolioRole: 'marketing_standalone',
  };
}

export function isMarketingStandaloneProperty(row: {
  description?: string | null;
  managed_meta?: unknown;
}): boolean {
  const meta = resolveManagedMeta(row.description, row.managed_meta);
  if (!meta) return false;
  const role = meta.portfolioRole;
  if (role === 'marketing_standalone') return true;
  return meta.operationalStatus === 'marketing_only' && meta.managementStatus === 'inactive';
}

export function isManagedPortfolioProperty(row: {
  description?: string | null;
  managed_meta?: unknown;
}): boolean {
  return !isMarketingStandaloneProperty(row);
}