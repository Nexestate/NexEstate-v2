import type { Lease, PropertyUnit } from '../types/domain';
import {
  displayRentAmount,
  leaseRentTerms,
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
    const t = leaseRentTerms(l);
    return Boolean(t.vatRateUndetermined);
  });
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
    return displayRentAmount(unitRentFallback, unitRentTermsWithoutLease(), showIncludingVat);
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
  const terms = lease ? leaseRentTerms(lease) : unitRentTermsWithoutLease();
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
    return 'חלק מהחוזים ללא שיעור מע״מ מוגדר';
  }
  if (propertyIncomeUsesUnitFallback(leases, propertyId)) return null;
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

export function unitRentTermsForDisplay(unitId: string, leases: Lease[]): RentVatTerms {
  const lease = activeLeaseForUnit(leases, unitId);
  return lease ? leaseRentTerms(lease) : unitRentTermsWithoutLease();
}

export function unitRentModeLabel(
  unitId: string,
  leases: Lease[],
  showIncludingVat: boolean,
  modeLabel: string,
): string {
  const terms = unitRentTermsForDisplay(unitId, leases);
  if (terms.withoutLeaseContext) return 'ללא חוזה פעיל';
  if (terms.vatRateUndetermined && showIncludingVat) return 'שיעור מע״מ לא מוגדר';
  return modeLabel;
}

export function unitRentCaption(
  unitId: string,
  leases: Lease[],
  showIncludingVat: boolean,
): string | null {
  const terms = unitRentTermsForDisplay(unitId, leases);
  return rentAmountCaption(terms, showIncludingVat);
}