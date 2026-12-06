import type { Lease, PropertyUnit } from '../types/domain';
import { displayRentAmount, leaseDisplayTerms, type RentVatSource, type RentVatTerms } from './rentVat';

export type LeaseRentDisplaySource = Pick<
  Lease,
  'monthly_rent' | 'include_vat' | 'vat_rate' | 'unit_id' | 'unit_monthly_rent'
> &
  RentVatSource;

export function unitMonthlyRentForLease(
  lease: Pick<Lease, 'unit_id' | 'unit_monthly_rent'>,
  override?: number | null,
): number | undefined {
  if (override != null && override > 0) return override;
  if (lease.unit_monthly_rent != null && lease.unit_monthly_rent > 0) return lease.unit_monthly_rent;
  return undefined;
}

export function leaseRentTermsForDisplay(
  lease: LeaseRentDisplaySource,
  unitMonthlyRent?: number | null,
): RentVatTerms {
  return leaseDisplayTerms(lease, unitMonthlyRentForLease(lease, unitMonthlyRent));
}

export function leaseRentDisplayAmount(
  lease: LeaseRentDisplaySource,
  showIncludingVat: boolean,
  unitMonthlyRent?: number | null,
): number {
  return displayRentAmount(
    lease.monthly_rent,
    leaseRentTermsForDisplay(lease, unitMonthlyRent),
    showIncludingVat,
  );
}

export function leaseRentDisplayRow(
  lease: LeaseRentDisplaySource,
  unitRentByUnitId?: Record<string, number | null | undefined>,
): { amount: number; terms: RentVatTerms } {
  const unitRent =
    unitMonthlyRentForLease(lease) ??
    (lease.unit_id ? unitRentByUnitId?.[lease.unit_id] : undefined);
  return {
    amount: lease.monthly_rent,
    terms: leaseRentTermsForDisplay(lease, unitRent),
  };
}

export function buildUnitRentByUnitId(
  units: Array<Pick<PropertyUnit, 'id' | 'monthly_rent'>>,
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const u of units) {
    if (u.monthly_rent != null && u.monthly_rent > 0) map[u.id] = u.monthly_rent;
  }
  return map;
}

export function enrichLeasesWithUnitMonthlyRent(
  leases: Lease[],
  units: Array<Pick<PropertyUnit, 'id' | 'monthly_rent'>>,
): Lease[] {
  if (!units.length) return leases;
  const byId = buildUnitRentByUnitId(units);
  return leases.map((l) => {
    if (l.unit_monthly_rent != null || !l.unit_id) return l;
    const rent = byId[l.unit_id];
    return rent != null ? { ...l, unit_monthly_rent: rent } : l;
  });
}