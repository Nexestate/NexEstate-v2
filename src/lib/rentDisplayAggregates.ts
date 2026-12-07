import type { Lease, PropertyUnit } from '../types/domain';
import {
  buildUnitRentByUnitId,
  leaseRentDisplayRow,
  leaseRentTermsForDisplay,
} from './leaseRentDisplay';
import {
  displayRentAmount,
  rentAmountCaption,
  sumDisplayRent,
  unitRentTermsWithoutLease,
  type RentVatTerms,
} from './rentVat';

export function activeLeasesForProperty(leases: Lease[], propertyId: string): Lease[] {
  return leases.filter((l) => l.property_id === propertyId && l.is_active);
}

export function activeLeaseForUnit(leases: Lease[], unitId: string): Lease | undefined {
  return leases.find((l) => l.unit_id === unitId && l.is_active);
}

export function propertyIncomeUsesUnitFallback(leases: Lease[], propertyId: string): boolean {
  return activeLeasesForProperty(leases, propertyId).length === 0;
}

export function propertyIncomeIsUncertain(
  leases: Lease[],
  propertyId: string,
  unitRentFallback?: number,
): boolean {
  const active = activeLeasesForProperty(leases, propertyId);
  if (active.length === 0) return Boolean(unitRentFallback && unitRentFallback > 0);
  return active.some((l) => {
    const terms = leaseRentTermsForDisplay(l);
    return Boolean(terms.vatRateUndetermined) || terms.rentBasis === 'uncertain';
  });
}

export function propertyIncomeDisplay(
  leases: Lease[],
  propertyId: string,
  showIncludingVat: boolean,
  unitRentFallback?: number,
  propertyUnits?: Array<Pick<PropertyUnit, 'id' | 'monthly_rent'>>,
): number {
  const unitRentMap = propertyUnits?.length ? buildUnitRentByUnitId(propertyUnits) : undefined;
  const rows = activeLeasesForProperty(leases, propertyId).map((l) =>
    leaseRentDisplayRow(l, unitRentMap),
  );
  if (rows.length > 0) return sumDisplayRent(rows, showIncludingVat);
  if (unitRentFallback && unitRentFallback > 0) {
    return displayRentAmount(unitRentFallback, unitRentTermsWithoutLease(), showIncludingVat);
  }
  return 0;
}

export function unitRentDisplayAmount(
  unit: Pick<PropertyUnit, 'id' | 'monthly_rent'>,
  leases: Lease[],
  showIncludingVat: boolean,
): number {
  const lease = activeLeaseForUnit(leases, unit.id);
  if (lease) {
    return displayRentAmount(
      lease.monthly_rent,
      leaseRentTermsForDisplay(lease, unit.monthly_rent),
      showIncludingVat,
    );
  }
  const amount = unit.monthly_rent ?? 0;
  if (!amount) return 0;
  return displayRentAmount(amount, unitRentTermsWithoutLease(), showIncludingVat);
}

export function portfolioIncomeDisplay(
  leases: Lease[],
  showIncludingVat: boolean,
  unitRentByUnitId?: Record<string, number | null | undefined>,
): number {
  return sumDisplayRent(
    leases
      .filter((l) => l.is_active)
      .map((l) => leaseRentDisplayRow(l, unitRentByUnitId)),
    showIncludingVat,
  );
}

export function propertyIncomeSubtitle(
  showIncludingVat: boolean,
  leases: Lease[],
  propertyId: string,
  unitRentFallback?: number,
): string | null {
  if (propertyIncomeUsesUnitFallback(leases, propertyId) && unitRentFallback && unitRentFallback > 0) {
    return 'ללא חוזה פעיל — לא חושב מע״מ';
  }
  if (propertyIncomeIsUncertain(leases, propertyId, unitRentFallback) && showIncludingVat) {
    return 'חלק מהחוזים ללא שיעור מע״מ מוגדר או דורשים אימות בסיס';
  }
  return null;
}

export function propertyIncomeModeLabel(
  showIncludingVat: boolean,
  modeLabel: string,
  leases: Lease[],
  propertyId: string,
  unitRentFallback?: number,
): string {
  if (propertyIncomeUsesUnitFallback(leases, propertyId) && unitRentFallback && unitRentFallback > 0) {
    return 'רשום ביחידה';
  }
  if (propertyIncomeIsUncertain(leases, propertyId, unitRentFallback) && showIncludingVat) {
    return 'חלקי מע״מ';
  }
  return modeLabel;
}

export function unitRentTermsForDisplay(unitId: string, leases: Lease[], unitMonthlyRent?: number | null): RentVatTerms {
  const lease = activeLeaseForUnit(leases, unitId);
  if (lease) return leaseRentTermsForDisplay(lease, unitMonthlyRent);
  return unitRentTermsWithoutLease();
}

export function unitRentModeLabel(
  unitId: string,
  leases: Lease[],
  showIncludingVat: boolean,
  modeLabel: string,
  unitMonthlyRent?: number | null,
): string {
  const terms = unitRentTermsForDisplay(unitId, leases, unitMonthlyRent);
  if (terms.withoutLeaseContext) return 'ללא חוזה פעיל';
  if (terms.vatRateUndetermined && showIncludingVat) return 'שיעור מע״מ לא מוגדר';
  if (terms.rentBasis === 'uncertain') return 'דורש אימות בסיס';
  return modeLabel;
}

export function unitRentCaption(
  unitId: string,
  leases: Lease[],
  showIncludingVat: boolean,
  unitMonthlyRent?: number | null,
): string | null {
  const terms = unitRentTermsForDisplay(unitId, leases, unitMonthlyRent);
  return rentAmountCaption(terms, showIncludingVat);
}