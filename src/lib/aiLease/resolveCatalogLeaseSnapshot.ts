import type { AiLeaseMatchCatalog } from './liveMatchCatalog';
import type { AiLeaseExistingLeaseSnapshot } from './types';

export function resolveCatalogLeaseSnapshot(
  catalog: AiLeaseMatchCatalog | null,
  leaseId: string | null | undefined,
): AiLeaseExistingLeaseSnapshot | null {
  if (!catalog || !leaseId) return null;
  const row = catalog.leases.find((l) => l.id === leaseId);
  if (!row) return null;
  const { property_id: _p, unit_id: _u, tenant_id: _t, label: _l, ...snap } = row;
  return snap;
}