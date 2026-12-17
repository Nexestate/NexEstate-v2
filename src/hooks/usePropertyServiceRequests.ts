import { useCallback } from 'react';
import { fetchServiceRequestsForProperty } from '../lib/services/serviceRequestsService';
import { useAsyncData } from './useAsyncData';

export function usePropertyServiceRequests(propertyId: string) {
  const fetcher = useCallback(
    () => fetchServiceRequestsForProperty(propertyId),
    [propertyId],
  );
  const { data, loading, error } = useAsyncData(fetcher, [propertyId]);
  return {
    orders: data?.orders ?? [],
    source: data?.source ?? 'demo',
    loading,
    error,
  };
}