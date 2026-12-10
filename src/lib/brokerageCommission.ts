export type CommissionType = 'percentage' | 'fixed' | 'rent_months' | 'custom';

export type VatMode = 'including' | 'excluding' | 'exempt';

export const COMMISSION_TYPE_LABELS: Record<CommissionType, string> = {
  percentage: 'אחוז משווי העסקה',
  fixed: 'סכום קבוע',
  rent_months: 'לפי חודשי שכירות',
  custom: 'מותאם אישית',
};

export const TRANSACTION_DEAL_TYPES = [
  { value: 'sale', label: 'מכירת נכס' },
  { value: 'purchase', label: 'רכישת נכס' },
  { value: 'rent', label: 'השכרת נכס' },
  { value: 'long_term_rent', label: 'שכירת נכס' },
  { value: 'business', label: 'תיווך בנדל״ן מסחרי' },
  { value: 'other', label: 'עסקה אחרת / מותאמת' },
] as const;

export function computeBrokerageCommissionPreview(input: {
  commissionType: CommissionType;
  commissionPercent: number;
  fixedAmount: number;
  rentMonths: number;
  monthlyRent: number;
  dealPrice: number;
  vatMode: VatMode;
  vatRate?: number;
}): { base: number; vat: number; total: number; summary: string } {
  const vatRate = input.vatRate ?? 0.18;
  let base = 0;
  switch (input.commissionType) {
    case 'percentage':
      base = (input.dealPrice * input.commissionPercent) / 100;
      break;
    case 'fixed':
      base = input.fixedAmount;
      break;
    case 'rent_months':
      base = input.monthlyRent * input.rentMonths;
      break;
    case 'custom':
      base = input.fixedAmount || (input.dealPrice * input.commissionPercent) / 100;
      break;
  }
  base = Math.max(0, Math.round(base * 100) / 100);

  let vat = 0;
  let total = base;
  if (input.vatMode === 'excluding') {
    vat = Math.round(base * vatRate * 100) / 100;
    total = base + vat;
  } else if (input.vatMode === 'including') {
    vat = Math.round((base - base / (1 + vatRate)) * 100) / 100;
  }

  const fmt = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 2 });
  const summary =
    input.vatMode === 'exempt'
      ? `עמלה מוערכת: ${fmt(base)} ₪ (פטור ממע״מ)`
      : input.vatMode === 'excluding'
        ? `עמלה: ${fmt(base)} ₪ + מע״מ ${fmt(vat)} ₪ = ${fmt(total)} ₪`
        : `עמלה כולל מע״מ: ${fmt(total)} ₪ (מתוכם מע״מ ${fmt(vat)} ₪)`;

  return { base, vat, total, summary };
}