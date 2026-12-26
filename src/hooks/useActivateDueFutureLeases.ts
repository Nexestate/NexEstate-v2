import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  activateDueFutureLeasesOnServerIfPersistEnabled,
  FUTURE_LEASES_ACTIVATED_EVENT,
  type FutureLeaseServerActivationResult,
} from '../lib/aiLease/futureLeaseServerActivation';
import { isAiLeasePersistToDatabaseEnabled } from '../lib/productCapabilities';

export function useActivateDueFutureLeases(): FutureLeaseServerActivationResult | null {
  const { user } = useAuth();
  const [result, setResult] = useState<FutureLeaseServerActivationResult | null>(null);

  useEffect(() => {
    setResult(null);
    if (!user?.id || !isAiLeasePersistToDatabaseEnabled()) return;
    let cancelled = false;
    void activateDueFutureLeasesOnServerIfPersistEnabled(user.id).then((next) => {
      if (!cancelled) setResult(next);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return result;
}

export function useFutureLeaseActivationRefresh(onRefresh: () => void): void {
  useEffect(() => {
    const handler = () => onRefresh();
    window.addEventListener(FUTURE_LEASES_ACTIVATED_EVENT, handler);
    return () => window.removeEventListener(FUTURE_LEASES_ACTIVATED_EVENT, handler);
  }, [onRefresh]);
}
