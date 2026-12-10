import { useCallback, useEffect, useState } from 'react';
import {
  fetchUnitMarketingListing,
  type MarketingListingRow,
} from '../lib/services/marketingListingService';
import { isDemoMode } from '../lib/services/serviceHelpers';
import { canDraftUnitListing, loadUnitListingDraftForUnit } from '../lib/marketingListingDraft';

export function useUnitMarketingListing(propertyId: string, unitId: string) {
  const [row, setRow] = useState<MarketingListingRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [useLocalFallback, setUseLocalFallback] = useState(false);

  const reload = useCallback(async () => {
    if (!canDraftUnitListing()) {
      setRow(null);
      return;
    }
    if (isDemoMode()) {
      setUseLocalFallback(true);
      setRow(null);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchUnitMarketingListing(propertyId, unitId);
      setRow(data);
      setUseLocalFallback(false);
    } catch {
      setUseLocalFallback(true);
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [propertyId, unitId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const hasLocalDraft = useLocalFallback && Boolean(loadUnitListingDraftForUnit(propertyId, unitId));

  return { row, loading, reload, useLocalFallback, hasLocalDraft };
}