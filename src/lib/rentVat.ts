import type { Lease, PropertyUnit, Tenant } from '../types/domain';
import { israelStandardVatRatePercentNow } from './vatRates';

export const RENT_VAT_STORAGE_KEY = 'nexestate.rentIncludesVat';

/** Current standard Israeli VAT rate for new transactions (dated schedule). */
export function currentStandardVatRateIl(now?: Date): number {
  return israelStandardVatRatePercentNow(now);
}

/** Snapshot at module load; prefer currentStandardVatRateIl() for new records. */
export const STANDARD_VAT_RATE_IL = currentStandardVatRateIl();

/** How `monthly_rent` is stored for VAT-enabled contracts. */
export type RentAmountBasis = 'net' | 'gross' | 'uncertain';

/** DB enum `finance_rent_amount_basis` on leases.monthly_rent_amount_basis */
export type FinanceRentAmountBasis = 'net' | 'gross' | 'unknown';

export type RentVatTerms = {
  includeVat: boolean;
  vatRate: number;
  rentBasis?: RentAmountBasis;
  /** include_vat true but vat_rate missing — do not convert. */
  vatRateUndetermined?: boolean;
  /** Unit amount without active lease VAT context. */
  withoutLeaseContext?: boolean;
};

export type RentVatSource = {
  include_vat?: boolean | null;
  vat_rate?: number | null;
  /** When set on lease row (future column); overrides inference. */
  monthly_rent_includes_vat?: boolean | null;
  /** Authoritative basis from leases.monthly_rent_amount_basis when not unknown. */
  monthly_rent_amount_basis?: FinanceRentAmountBasis | null;
};

/** Persisted basis for new/updated leases (finance rent charges require non-unknown when VAT applies). */
export function rentAmountBasisForLeaseStorage(
  includeVat: boolean,
  amountIncludesVat: boolean,
): FinanceRentAmountBasis {
  if (!includeVat) return 'gross';
  return amountIncludesVat ? 'gross' : 'net';
}

function basisFromFinanceColumn(
  basis: FinanceRentAmountBasis | null | undefined,
): RentAmountBasis | null {
  if (basis === 'gross') return 'gross';
  if (basis === 'net') return 'net';
  return null;
}

/**
 * Infer whether `monthly_rent` on a VAT-liable contract is stored gross or net.
 * Import path: lease net ≠ unit gross (e.g. 1355.93 vs 1600).
 * UI path: lease monthly_rent copied from unit marketing rent (both gross).
 */
export function inferRentAmountBasis(
  monthlyRent: number,
  source: RentVatSource,
  unitMonthlyRent?: number | null,
): RentAmountBasis {
  if (source.include_vat !== true) return 'gross';
  const fromDb = basisFromFinanceColumn(source.monthly_rent_amount_basis);
  if (fromDb) return fromDb;
  if (source.monthly_rent_includes_vat === true) return 'gross';
  if (source.monthly_rent_includes_vat === false) return 'net';

  if (unitMonthlyRent != null && unitMonthlyRent > 0) {
    if (Math.abs(monthlyRent - unitMonthlyRent) < 0.02) return 'gross';
    const rate = source.vat_rate ?? currentStandardVatRateIl();
    if (typeof rate === 'number' && rate > 0) {
      const impliedGross = grossFromNet(monthlyRent, rate);
      if (Math.abs(impliedGross - unitMonthlyRent) < 0.05) return 'net';
    }
    // A rent that merely differs from the unit rent is not evidence of either basis.
  }

  const fractional = roundMoney(Math.abs(monthlyRent % 1));
  if (fractional !== 0) return 'net';

  return 'uncertain';
}

export function resolveRentVatTerms(source?: RentVatSource | null): RentVatTerms {
  if (!source || source.include_vat !== true) {
    return { includeVat: false, vatRate: currentStandardVatRateIl(), rentBasis: 'gross' };
  }
  if (typeof source.vat_rate === 'number' && source.vat_rate > 0) {
    return { includeVat: true, vatRate: source.vat_rate };
  }
  return {
    includeVat: true,
    vatRate: currentStandardVatRateIl(),
    vatRateUndetermined: true,
  };
}

export function leaseDisplayTerms(
  lease: Pick<Lease, 'monthly_rent' | 'include_vat' | 'vat_rate'> & RentVatSource,
  unitMonthlyRent?: number | null,
): RentVatTerms {
  const base = resolveRentVatTerms(lease);
  if (!base.includeVat || base.vatRateUndetermined) return base;
  return {
    ...base,
    rentBasis: inferRentAmountBasis(lease.monthly_rent, lease, unitMonthlyRent),
  };
}

export function newLeaseVatPayload(
  includeVat: boolean,
  vatRatePercent: number,
  amountIncludesVat: boolean,
): RentVatSource & { monthly_rent_includes_vat?: boolean | null } {
  if (!includeVat) {
    return { include_vat: false, vat_rate: null, monthly_rent_includes_vat: null };
  }
  return {
    include_vat: true,
    vat_rate: vatRatePercent,
    monthly_rent_includes_vat: amountIncludesVat,
  };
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

  const basis = terms.rentBasis ?? 'net';
  if (basis === 'uncertain') return roundMoney(storedAmount);

  if (basis === 'gross') {
    if (showIncludingVat) return roundMoney(storedAmount);
    return netFromGross(storedAmount, terms.vatRate);
  }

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
    vatRate: currentStandardVatRateIl(),
    withoutLeaseContext: true,
    rentBasis: 'gross',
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
  if (terms.rentBasis === 'uncertain' && terms.includeVat) {
    return 'בסיס המע״מ של הסכום לא ברור — יש לאמת בחוזה';
  }
  return null;
}

export function rentStoredBasisLabel(basis: RentAmountBasis | undefined): string {
  if (basis === 'gross') return 'הסכום בחוזה כולל מע״מ';
  if (basis === 'net') return 'הסכום בחוזה ללא מע״מ';
  if (basis === 'uncertain') return 'בסיס המע״מ דורש אימות';
  return 'ללא חישוב מע״מ';
}

export function rentPreviewPair(
  storedAmount: number,
  terms: RentVatTerms,
): { includingVat: number; excludingVat: number } {
  return {
    includingVat: displayRentAmount(storedAmount, terms, true),
    excludingVat: displayRentAmount(storedAmount, terms, false),
  };
}

export function rentColumnHeader(showIncludingVat: boolean, uncertain?: boolean): string {
  if (uncertain) return 'דמי שכירות (ללא הגדרת מע״מ מלאה)';
  return `דמי שכירות (${rentDisplayModeLabel(showIncludingVat)})`;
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