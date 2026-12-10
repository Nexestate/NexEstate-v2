import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  disconnectIntegration,
  fetchIntegrationConnections,
  type IntegrationConnectionPublic,
} from '../lib/services/integrationConnectionService';

export function useIntegrationConnections() {
  const { user } = useAuth();
  const [rows, setRows] = useState<IntegrationConnectionPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIntegrationConnections();
      setRows(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שגיאה בטעינת חיבורים');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const disconnect = useCallback(
    async (providerSlug: string) => {
      await disconnectIntegration(providerSlug);
      await refresh();
    },
    [refresh],
  );

  const bySlug = useCallback(
    (slug: string) => rows.find((r) => r.provider_slug === slug),
    [rows],
  );

  return { rows, loading, error, refresh, disconnect, bySlug };
}