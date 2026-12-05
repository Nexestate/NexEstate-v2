import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
import {
  propertyIncomeDisplay,
  portfolioIncomeDisplay,
  unitRentDisplayAmount,
} from '../lib/rentDisplayAggregates';
import type { Lease, PropertyUnit } from '../types/domain';

type RentDisplayContextValue = {
  showIncludingVat: boolean;
  setShowIncludingVat: (value: boolean) => void;
  modeLabel: string;
  formatRent: (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) => string;
  formatLeaseRent: (lease: Pick<Lease, 'monthly_rent' | 'include_vat' | 'vat_rate'>) => string;
  formatPropertyIncome: (leases: Lease[], propertyId: string, unitRentFallback?: number) => string;
  formatPortfolioIncome: (leases: Lease[]) => string;
  formatUnitRent: (unit: Pick<PropertyUnit, 'id' | 'monthly_rent'>, leases: Lease[]) => string;
  propertyIncomeAmount: (leases: Lease[], propertyId: string, unitRentFallback?: number) => number;
  displayAmount: (storedAmount: number, terms?: RentVatTerms | RentVatSource | null) => number;
};

const RentDisplayContext = createContext<RentDisplayContextValue | null>(null);

export function RentDisplayProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId?: string | null;
}) {
  const [showIncludingVat, setShowIncludingVatState] = useState(() =>
    readRentIncludesVatPreference(userId),
  );

  useEffect(() => {
    setShowIncludingVatState(readRentIncludesVatPreference(userId));
  }, [userId]);

  const setShowIncludingVat = useCallback(
    (value: boolean) => {
      setShowIncludingVatState(value);
      persistRentIncludesVatPreference(value, userId);
    },
    [userId],
  );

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

  const propertyIncomeAmount = useCallback(
    (leases: Lease[], propertyId: string, unitRentFallback?: number) =>
      propertyIncomeDisplay(leases, propertyId, showIncludingVat, unitRentFallback),
    [showIncludingVat],
  );

  const formatPropertyIncome = useCallback(
    (leases: Lease[], propertyId: string, unitRentFallback?: number) =>
      formatCurrency(propertyIncomeAmount(leases, propertyId, unitRentFallback)),
    [propertyIncomeAmount],
  );

  const formatPortfolioIncome = useCallback(
    (leases: Lease[]) => formatCurrency(portfolioIncomeDisplay(leases, showIncludingVat)),
    [showIncludingVat],
  );

  const formatUnitRent = useCallback(
    (unit: Pick<PropertyUnit, 'id' | 'monthly_rent'>, leases: Lease[]) =>
      formatCurrency(unitRentDisplayAmount(unit, leases, showIncludingVat)),
    [showIncludingVat],
  );

  const value = useMemo(
    () => ({
      showIncludingVat,
      setShowIncludingVat,
      modeLabel: rentDisplayModeLabel(showIncludingVat),
      formatRent,
      formatLeaseRent,
      formatPropertyIncome,
      formatPortfolioIncome,
      formatUnitRent,
      propertyIncomeAmount,
      displayAmount,
    }),
    [
      showIncludingVat,
      setShowIncludingVat,
      formatRent,
      formatLeaseRent,
      formatPropertyIncome,
      formatPortfolioIncome,
      formatUnitRent,
      propertyIncomeAmount,
      displayAmount,
    ],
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