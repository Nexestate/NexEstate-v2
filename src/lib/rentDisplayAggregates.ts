import type { Lease, PropertyUnit } from '../types/domain';
import { displayRentAmount, leaseRentTerms, sumDisplayRent, unitRentTerms } from './rentVat';

export function activeLeasesForProperty(leases: Lease[], propertyId: string): Lease[] {
  return leases.filter((l) => l.property_id === propertyId && l.is_active);
}

export function activeLeaseForUnit(leases: Lease[], unitId: string): Lease | undefined {
  return leases.find((l) => l.unit_id === unitId && l.is_active);
}

export function propertyIncomeDisplay(
  leases: Lease[],
  propertyId: string,
  showIncludingVat: boolean,
  unitRentFallback?: number,
): number {
  const rows = activeLeasesForProperty(leases, propertyId).map((l) => ({
    amount: l.monthly_rent,
    terms: leaseRentTerms(l),
  }));
  if (rows.length > 0) return sumDisplayRent(rows, showIncludingVat);
  if (unitRentFallback && unitRentFallback > 0) {
    return displayRentAmount(unitRentFallback, unitRentTerms(), showIncludingVat);
  }
  return 0;
}

export function unitRentDisplayAmount(
  unit: Pick<PropertyUnit, 'id' | 'monthly_rent'>,
  leases: Lease[],
  showIncludingVat: boolean,
): number {
  const amount = unit.monthly_rent ?? 0;
  if (!amount) return 0;
  const lease = activeLeaseForUnit(leases, unit.id);
  const terms = lease ? leaseRentTerms(lease) : unitRentTerms(unit);
  return displayRentAmount(amount, terms, showIncludingVat);
}

export function portfolioIncomeDisplay(leases: Lease[], showIncludingVat: boolean): number {
  return sumDisplayRent(
    leases
      .filter((l) => l.is_active)
      .map((l) => ({ amount: l.monthly_rent, terms: leaseRentTerms(l) })),
    showIncludingVat,
  );
}