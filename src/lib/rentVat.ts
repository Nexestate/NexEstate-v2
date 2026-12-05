import type { Lease, PropertyUnit, Tenant } from '../types/domain';

export const RENT_VAT_STORAGE_KEY = 'nexestate.rentIncludesVat';

/** Standard Israeli VAT rate from 2025-01-01 (new leases default when VAT applies). */
export const STANDARD_VAT_RATE_IL = 18;

export type RentVatTerms = {
  includeVat: boolean;
  vatRate: number;
  /** include_vat true but vat_rate missing — do not gross-up. */
  vatRateUndetermined?: boolean;
  /** Unit amount without active lease VAT context. */
  withoutLeaseContext?: boolean;
};

export type RentVatSource = {
  include_vat?: boolean | null;
  vat_rate?: number | null;
};

/**
 * DB convention: `monthly_rent` is **net** when `include_vat` is true.
 */
export function resolveRentVatTerms(source?: RentVatSource | null): RentVatTerms {
  if (!source || source.include_vat !== true) {
    return { includeVat: false, vatRate: STANDARD_VAT_RATE_IL };
  }
  if (typeof source.vat_rate === 'number' && source.vat_rate > 0) {
    return { includeVat: true, vatRate: source.vat_rate };
  }
  return {
    includeVat: true,
    vatRate: STANDARD_VAT_RATE_IL,
    vatRateUndetermined: true,
  };
}

export function newLeaseVatPayload(includeVat: boolean, vatRatePercent: number): RentVatSource {
  if (!includeVat) return { include_vat: false, vat_rate: null };
  return { include_vat: true, vat_rate: vatRatePercent };
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function grossFromNet(net: number, vatRate: number): number {
  return roundMoney(net * (1 + vatRate / 100));
}

export function netFromGross(gross: number, vatRate: number): number {
  return roundMoney(gross / (1 + vatRate / 100));
}

export function displayRentAmount(
  storedAmount: number,
  terms: RentVatTerms,
  showIncludingVat: boolean,
): number {
  if (!Number.isFinite(storedAmount)) return 0;
  if (terms.withoutLeaseContext || terms.vatRateUndetermined) {
    return roundMoney(storedAmount);
  }
  if (!terms.includeVat) return roundMoney(storedAmount);
  if (showIncludingVat) return grossFromNet(storedAmount, terms.vatRate);
  return roundMoney(storedAmount);
}

export function sumDisplayRent(
  items: Array<{ amount: number; terms: RentVatTerms }>,
  showIncludingVat: boolean,
): number {
  return roundMoney(
    items.reduce((acc, row) => acc + displayRentAmount(row.amount, row.terms, showIncludingVat), 0),
  );
}

export function leaseRentTerms(lease: Pick<Lease, 'include_vat' | 'vat_rate'>): RentVatTerms {
  return resolveRentVatTerms(lease);
}

export function unitRentTermsWithoutLease(): RentVatTerms {
  return {
    includeVat: false,
    vatRate: STANDARD_VAT_RATE_IL,
    withoutLeaseContext: true,
  };
}

/** @deprecated use unitRentTermsWithoutLease for display */
export function unitRentTerms(_unit?: Pick<PropertyUnit, 'monthly_rent'>): RentVatTerms {
  return unitRentTermsWithoutLease();
}

export function tenantRentTerms(tenant: Pick<Tenant, 'monthly_rent'> & RentVatSource): RentVatTerms {
  return resolveRentVatTerms(tenant);
}

export function rentAmountCaption(terms: RentVatTerms, showIncludingVat: boolean): string | null {
  if (terms.withoutLeaseContext) {
    return 'ללא חוזה פעיל — לא חושב מע״מ';
  }
  if (terms.vatRateUndetermined && showIncludingVat) {
    return 'חייב במע״מ — שיעור לא מוגדר בחוזה';
  }
  return null;
}

export function rentColumnHeader(showIncludingVat: boolean, uncertain?: boolean): string {
  if (uncertain) return 'שכ״ד (ללא הגדרת מע״מ מלאה)';
  return `שכ״ד (${rentDisplayModeLabel(showIncludingVat)})`;
}

export function rentVatStorageKey(userId?: string | null): string {
  if (userId) return `${RENT_VAT_STORAGE_KEY}.${userId}`;
  return RENT_VAT_STORAGE_KEY;
}

export function readRentIncludesVatPreference(userId?: string | null): boolean {
  try {
    const raw = localStorage.getItem(rentVatStorageKey(userId));
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    /* ignore */
  }
  return true;
}

export function persistRentIncludesVatPreference(value: boolean, userId?: string | null): void {
  try {
    localStorage.setItem(rentVatStorageKey(userId), value ? 'true' : 'false');
  } catch {
    /* ignore */
  }
}

export function rentDisplayModeLabel(showIncludingVat: boolean): string {
  return showIncludingVat ? 'כולל מע״מ' : 'ללא מע״מ';
}