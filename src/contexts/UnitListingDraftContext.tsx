import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { UnitListingDraftModal } from '../components/broker/UnitListingDraftModal';
import type { PropertyUnit, PropertyWithUnits } from '../types/domain';

type PropertySlice = Pick<PropertyWithUnits, 'id' | 'title' | 'city' | 'address'>;

type DraftTarget = {
  property: PropertySlice;
  unit: PropertyUnit;
};

const UnitListingDraftContext = createContext<{
  openUnitListingDraft: (target: DraftTarget) => void;
} | null>(null);

export function UnitListingDraftProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<DraftTarget | null>(null);

  const openUnitListingDraft = useCallback((next: DraftTarget) => {
    setTarget(next);
  }, []);

  const value = useMemo(() => ({ openUnitListingDraft }), [openUnitListingDraft]);

  return (
    <UnitListingDraftContext.Provider value={value}>
      {children}
      {target ? (
        <UnitListingDraftModal
          open
          onClose={() => setTarget(null)}
          property={target.property}
          unit={target.unit}
        />
      ) : null}
    </UnitListingDraftContext.Provider>
  );
}

export function useUnitListingDraft(): { openUnitListingDraft: (target: DraftTarget) => void } {
  const ctx = useContext(UnitListingDraftContext);
  if (!ctx) {
    throw new Error('useUnitListingDraft must be used within UnitListingDraftProvider');
  }
  return ctx;
}