import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { fetchAccessiblePropertyById } from '../lib/services/accessiblePropertiesService';
import {
  fetchLeasesForProperties,
  fetchPayments,
  fetchSigningLinks,
  fetchTenantsForProperties,
} from '../lib/services';
import {
  buildPropertyActivity,
  buildWorkspaceActions,
  buildWorkspaceSnapshot,
} from '../lib/propertyWorkspace';
import type { Lease, Payment, PropertyWithUnits, SigningLink, Tenant } from '../types/domain';
import { loadIsolatedAtomicState } from '../lib/aiLease/isolatedAtomicSave';
import { overlayIsolatedPropertyWorkspace } from '../lib/aiLease/overlayIsolatedWorkspace';
import { historyTitleHe, listRentalHistory } from '../lib/aiLease/rentalHistory';
import { formatBusinessDate } from '../lib/datetimeIl';
import { isDemoMode } from '../lib/services/serviceHelpers';
import { fetchRentalHistory } from '../lib/services/rentalHistoryService';
import type { IsolatedSaveHistory } from '../lib/aiLease/isolatedAtomicSave';

async function loadOptional<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.warn(`[usePropertyWorkspace] ${label} failed`, err);
    return fallback;
  }
}

export function usePropertyWorkspace(propertyId?: string) {
  const { user, loading: authLoading } = useAuth();
  const [property, setProperty] = useState<PropertyWithUnits | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [links, setLinks] = useState<SigningLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dbHistory, setDbHistory] = useState<IsolatedSaveHistory[]>([]);

  const reload = useCallback(() => {
    if (!propertyId) {
      setProperty(null);
      setLoading(false);
      return;
    }
    if (authLoading || !user?.id) {
      setLoading(true);
      return;
    }

    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        const p = await fetchAccessiblePropertyById(user.id, propertyId, user.role);
        if (!p) {
          setProperty(null);
          setTenants([]);
          setLeases([]);
          setPayments([]);
          setLinks([]);
          return;
        }

        const [t, l, pay, allLinks] = await Promise.all([
          loadOptional('tenants', () => fetchTenantsForProperties([propertyId], user.id), [] as Tenant[]),
          loadOptional('leases', () => fetchLeasesForProperties([propertyId]), [] as Lease[]),
          loadOptional('payments', () => fetchPayments([propertyId]), [] as Payment[]),
          loadOptional('signing links', () => fetchSigningLinks(user.id), [] as SigningLink[]),
        ]);

        const overlaid = isDemoMode()
          ? overlayIsolatedPropertyWorkspace({
              property: p,
              tenants: t,
              leases: l,
              state: loadIsolatedAtomicState(user.id),
            })
          : { property: p, tenants: t, leases: l };

        setProperty(overlaid.property);
        setTenants(overlaid.tenants);
        setLeases(overlaid.leases);
        setPayments(pay);
        setLinks(allLinks.filter((link) => link.property_id === propertyId));
      } catch (err) {
        console.error('[usePropertyWorkspace] load failed', err);
        setLoadError(err instanceof Error ? err.message : 'שגיאה בטעינת הנכס');
        setProperty(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [propertyId, authLoading, user?.id, user?.role]);

  useEffect(() => {
    reload();
  }, [reload]);

  const snapshot = useMemo(
    () =>
      property
        ? buildWorkspaceSnapshot({ property, tenants, leases, payments, links })
        : null,
    [property, tenants, leases, payments, links],
  );

  const actions = useMemo(
    () => (snapshot && propertyId ? buildWorkspaceActions(snapshot, propertyId) : []),
    [snapshot, propertyId],
  );

  useEffect(() => {
    if (!user?.id || !propertyId || isDemoMode()) {
      setDbHistory([]);
      return;
    }
    let cancelled = false;
    void fetchRentalHistory(user.id, { propertyId })
      .then((result) => {
        if (!cancelled) setDbHistory(result.source === 'database' ? result.rows : []);
      })
      .catch(() => {
        if (!cancelled) setDbHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, user?.id]);

  const activity = useMemo(() => {
    const base = buildPropertyActivity({ leases, payments, links });
    if (!user?.id || !propertyId) return base;
    const isolated = loadIsolatedAtomicState(user.id);
    const rows = dbHistory.length > 0 ? dbHistory : listRentalHistory(isolated, { propertyId });
    const extra = rows.map((row) => ({
      id: `rental-${row.idempotencyKey}`,
      at: new Date(row.at).toISOString(),
      title: historyTitleHe(row),
      detail: [
        row.previousTenantId
          ? `${isolated.tenants.find((tenant) => tenant.id === row.previousTenantId)?.display_name ?? row.previousTenantId} → ${isolated.tenants.find((tenant) => tenant.id === row.tenantId)?.display_name ?? row.tenantId}`
          : null,
        row.effectiveDate ? `תחולה ${formatBusinessDate(row.effectiveDate)}` : null,
        row.notes,
      ]
        .filter(Boolean)
        .join(' · '),
    }));
    return [...extra, ...base].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 20);
  }, [dbHistory, leases, payments, links, propertyId, user?.id]);

  return {
    property,
    tenants,
    leases,
    payments,
    links,
    snapshot,
    actions,
    activity,
    loading,
    loadError,
    reload,
  };
}
