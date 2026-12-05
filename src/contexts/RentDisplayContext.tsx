import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  displayRentAmount,
  leaseRentTerms,
  persistRentIncludesVatPreference,
  readRentIncludesVatPreference,
  rentDisplayModeLabel,
  resolveRentVatTerms,
  type RentVatSource,
  type RentVatTerms,
} from '../lib/rentVat';
import { formatCurrency } from '../lib/utils';
import type { Lease } from '../types/domain';

type RentDisplayContextValue = {
  showIncludingVat: boolean;
  setShowIncludingVat: (value: boolean) => void;
  modeLabel: string;
  formatRent: (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) => string;
  formatLeaseRent: (lease: Pick<Lease, 'monthly_rent' | 'include_vat' | 'vat_rate'>) => string;
  displayAmount: (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) => number;
};

const RentDisplayContext = createContext<RentDisplayContextValue | null>(null);

export function RentDisplayProvider({ children }: { children: ReactNode }) {
  const [showIncludingVat, setShowIncludingVatState] = useState(() => readRentIncludesVatPreference());

  const setShowIncludingVat = useCallback((value: boolean) => {
    setShowIncludingVatState(value);
    persistRentIncludesVatPreference(value);
  }, []);

  const displayAmount = useCallback(
    (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) => {
      const resolved =
        terms && 'includeVat' in terms ? terms : resolveRentVatTerms(terms ?? undefined);
      return displayRentAmount(storedAmount, resolved as RentVatTerms, showIncludingVat);
    },
    [showIncludingVat],
  );

  const formatRent = useCallback(
    (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) =>
      formatCurrency(displayAmount(storedAmount, terms)),
    [displayAmount],
  );

  const formatLeaseRent = useCallback(
    (lease: Pick<Lease, 'monthly_rent' | 'include_vat' | 'vat_rate'>) =>
      formatRent(lease.monthly_rent, leaseRentTerms(lease)),
    [formatRent],
  );

  const value = useMemo(
    () => ({
      showIncludingVat,
      setShowIncludingVat,
      modeLabel: rentDisplayModeLabel(showIncludingVat),
      formatRent,
      formatLeaseRent,
      displayAmount,
    }),
    [showIncludingVat, setShowIncludingVat, formatRent, formatLeaseRent, displayAmount],
  );

  return <RentDisplayContext.Provider value={value}>{children}</RentDisplayContext.Provider>;
}

export function useRentDisplay(): RentDisplayContextValue {
  const ctx = useContext(RentDisplayContext);
  if (!ctx) {
    throw new Error('useRentDisplay must be used within RentDisplayProvider');
  }
  return ctx;
}