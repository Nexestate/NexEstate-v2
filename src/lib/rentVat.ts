import type { Lease, PropertyUnit, Tenant } from '../types/domain';

export const RENT_VAT_STORAGE_KEY = 'nexestate.rentIncludesVat';

/** Default VAT when lease has include_vat but no rate (legacy imports used 17–18). */
export const FALLBACK_VAT_RATE = 17;

export type RentVatTerms = {
  includeVat: boolean;
  vatRate: number;
};

export type RentVatSource = {
  include_vat?: boolean | null;
  vat_rate?: number | null;
};

/**
 * DB convention (import + leases): `monthly_rent` is stored **net** (ללא מע״מ)
 * when `include_vat` is true; when false/null, amount is shown as stored.
 */
export function resolveRentVatTerms(source?: RentVatSource | null): RentVatTerms {
  if (!source || source.include_vat !== true) {
    return { includeVat: false, vatRate: FALLBACK_VAT_RATE };
  }
  const rate =
    typeof source.vat_rate === 'number' && source.vat_rate > 0
      ? source.vat_rate
      : FALLBACK_VAT_RATE;
  return { includeVat: true, vatRate: rate };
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

export function unitRentTerms(_unit?: Pick<PropertyUnit, 'monthly_rent'>): RentVatTerms {
  return { includeVat: false, vatRate: FALLBACK_VAT_RATE };
}

export function tenantRentTerms(tenant: Pick<Tenant, 'monthly_rent'> & RentVatSource): RentVatTerms {
  return resolveRentVatTerms(tenant);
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