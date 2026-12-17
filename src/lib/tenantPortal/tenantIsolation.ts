/** Client-side tenant scoping — defense in depth alongside RLS. */

export function normalizeTenantEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function tenantIdsForProfileEmail(
  profileEmail: string | null | undefined,
  tenants: ReadonlyArray<{ id: string; email?: string | null }>,
): string[] {
  const needle = normalizeTenantEmail(profileEmail);
  if (!needle) return [];
  return tenants.filter((t) => normalizeTenantEmail(t.email) === needle).map((t) => t.id);
}

export function filterRowsByTenantIds<T>(
  rows: T[],
  allowedTenantIds: ReadonlySet<string>,
  getTenantId: (row: T) => string | null | undefined,
): T[] {
  if (allowedTenantIds.size === 0) return [];
  return rows.filter((row) => {
    const tid = getTenantId(row);
    return tid != null && allowedTenantIds.has(tid);
  });
}

export function serviceRequestVisibleToTenantViewer(
  row: { tenant_id?: string | null; created_by?: string | null },
  opts: { allowedTenantIds: ReadonlySet<string>; viewerUserId?: string | null },
): boolean {
  const { allowedTenantIds, viewerUserId } = opts;
  if (row.tenant_id && allowedTenantIds.has(row.tenant_id)) return true;
  if (viewerUserId && row.created_by === viewerUserId && row.tenant_id && allowedTenantIds.has(row.tenant_id)) {
    return true;
  }
  return false;
}

export function filterRowsByPropertyId<T>(
  rows: T[],
  propertyId: string,
  getPropertyId: (row: T) => string | null | undefined,
): T[] {
  return rows.filter((row) => getPropertyId(row) === propertyId);
}

export function filterPortalDocumentsByTenantScope<
  T extends { tenant_id: string; org_id: string },
>(rows: T[], opts: { tenantIds: ReadonlySet<string>; orgIds: ReadonlySet<string> }): T[] {
  const { tenantIds, orgIds } = opts;
  if (tenantIds.size === 0 || orgIds.size === 0) return [];
  return rows.filter((row) => tenantIds.has(row.tenant_id) && orgIds.has(row.org_id));
}