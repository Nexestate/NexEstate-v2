export type VatMode = 'including' | 'excluding' | 'exempt';

export const DEAL_TYPE_LABELS: Record<string, string> = {
  sale: 'מכירת נכס',
  purchase: 'רכישת נכס',
  rent: 'השכרת נכס',
  long_term_rent: 'שכירת נכס',
  business: 'תיווך בנדל״ן מסחרי',
  other: 'עסקה אחרת / מותאמת',
};

export function parseBrokerageHidden(hidden: string | null | undefined): {
  vat_mode?: VatMode;
  commission_rent_months?: number;
} {
  if (!hidden) return {};
  try {
    const o = JSON.parse(hidden) as Record<string, unknown>;
    if (o.isBrokerageDraft) return {};
    return {
      vat_mode: (o.vat_mode as VatMode) ?? undefined,
      commission_rent_months: o.commission_rent_months != null ? Number(o.commission_rent_months) : undefined,
    };
  } catch {
    return {};
  }
}

export function computeCommissionTotals(link: Record<string, unknown>): {
  summary: string;
  base: number;
  vat: number;
  total: number;
} {
  const vatRate = 0.18;
  const hidden = parseBrokerageHidden(link.hidden_details as string | null);
  const vatMode: VatMode = hidden.vat_mode ?? 'excluding';
  const commissionType = String(link.commission_type ?? 'percentage');
  const price = Number(link.price ?? 0);
  const pct = Number(link.commission_percent ?? 0);
  const fixed = Number(link.minimum_commission ?? 0);
  const rentMonths = hidden.commission_rent_months ?? 0;
  const monthlyRent = price;

  let base = 0;
  switch (commissionType) {
    case 'fixed':
      base = fixed;
      break;
    case 'rent_months':
      base = monthlyRent * rentMonths;
      break;
    case 'custom':
      base = fixed || (price * pct) / 100;
      break;
    default:
      base = (price * pct) / 100;
  }
  base = Math.max(0, Math.round(base * 100) / 100);

  let vat = 0;
  let total = base;
  if (vatMode === 'excluding') {
    vat = Math.round(base * vatRate * 100) / 100;
    total = base + vat;
  } else if (vatMode === 'including') {
    vat = Math.round((base - base / (1 + vatRate)) * 100) / 100;
  }

  const fmt = (n: number) =>
    n.toLocaleString('he-IL', { maximumFractionDigits: 2 });
  const summary =
    vatMode === 'exempt'
      ? `עמלת תיווך מוערכת: ${fmt(base)} ₪ (פטור ממע״מ)`
      : vatMode === 'excluding'
        ? `עמלת תיווך: ${fmt(base)} ₪ + מע״מ ${fmt(vat)} ₪ = ${fmt(total)} ₪`
        : `עמלת תיווך כולל מע״מ: ${fmt(total)} ₪ (מתוכם מע״מ ${fmt(vat)} ₪)`;

  return { summary, base, vat, total };
}