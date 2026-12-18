import { useCallback } from 'react';
import { fetchVendorsForSession } from '../lib/services/serviceRequestsService';
import { useAsyncData } from './useAsyncData';

export function useVendorsList(userId: string | undefined) {
  const fetcher = useCallback(async () => {
    if (!userId) return { vendors: [], source: 'live' as const };
    return fetchVendorsForSession(userId);
  }, [userId]);
  const { data, loading, error, reload } = useAsyncData(fetcher, [userId]);
  return {
    vendors: data?.vendors ?? [],
    source: data?.source ?? 'live',
    loading,
    error,
    reload,
  };
}
