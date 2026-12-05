import { useCallback, useEffect, useState } from 'react';
import { fetchLeases } from '../lib/services';
import type { Lease } from '../types/domain';

export function useBrokerActiveLeases(managerId: string | undefined) {
  const [leases, setLeases] = useState<Lease[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(() => {
    if (!managerId) {
      setLeases([]);
      return;
    }
    setLoading(true);
    void fetchLeases(managerId)
      .then(setLeases)
      .catch((err) => {
        console.warn('[useBrokerActiveLeases]', err);
        setLeases([]);
      })
      .finally(() => setLoading(false));
  }, [managerId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { leases, loading, reload };
}