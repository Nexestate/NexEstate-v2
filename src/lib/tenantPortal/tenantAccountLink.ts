import { normalizeTenantEmail } from './tenantIsolation';

export type TenantLinkRow = {
  id: string;
  email?: string | null;
  auth_user_id?: string | null;
  full_name?: string | null;
};

/**
 * Account linking: verified auth user id wins.
 * Confirmed session email is a compatibility fallback only when auth_user_id is empty.
 */
export function tenantIdsForVerifiedAccount(input: {
  userId: string;
  confirmedEmail: string;
  tenants: ReadonlyArray<TenantLinkRow>;
}): string[] {
  const email = normalizeTenantEmail(input.confirmedEmail);
  if (!input.userId || !email) return [];
  const linked = input.tenants.filter((row) => row.auth_user_id === input.userId).map((row) => row.id);
  if (linked.length > 0) return [...new Set(linked)];
  const emailMatches = input.tenants.filter(
    (row) => !row.auth_user_id && normalizeTenantEmail(row.email) === email,
  );
  const names = new Set(
    emailMatches.map((row) => (row.full_name ?? '').trim().toLowerCase()).filter(Boolean),
  );
  if (emailMatches.length === 0 || names.size !== 1) return [];
  return [...new Set(emailMatches.map((row) => row.id))];
}

export function tenantCanViewHistoricalLeaseDocuments(opts: {
  leaseEnded: boolean;
  tenantIds: ReadonlyArray<string>;
  documentTenantId: string;
}): boolean {
  if (!opts.tenantIds.includes(opts.documentTenantId)) return false;
  return true;
}
