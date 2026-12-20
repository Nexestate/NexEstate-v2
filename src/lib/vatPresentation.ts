import { formatVatRatePercentHe, normalizeVatRateToPercent } from './vatRates';
import type { AiLeaseExtractionFields } from './aiLease/types';
import { grossFromNet, netFromGross, roundMoney } from './rentVat';

export type VatChargeMode =
  | 'added_on_top'
  | 'included_in_rent'
  | 'not_charged'
  | 'needs_verification';

export type VatPresentation = {
  chargeMode: VatChargeMode;
  chargeModeLabelHe: string;
  ratePercent: number | null;
  rateLabelHe: string;
  rentNet: number | null;
  vatAmount: number | null;
  rentGross: number | null;
};

function chargeModeFromFields(fields: Pick<AiLeaseExtractionFields, 'include_vat' | 'vat_display'>): VatChargeMode {
  const display = String(fields.vat_display?.value ?? '').trim();
  if (/בתוספת|לא\s*כולל|יצורף/i.test(display)) return 'added_on_top';
  if (/כולל/i.test(display)) return 'included_in_rent';
  if (fields.include_vat?.value === true) return 'included_in_rent';
  if (fields.include_vat?.value === false) return 'added_on_top';
  if (display) return 'needs_verification';
  return 'needs_verification';
}

export function vatChargeModeLabelHe(mode: VatChargeMode): string {
  switch (mode) {
    case 'added_on_top':
      return 'מע״מ בתוספת לדמי השכירות';
    case 'included_in_rent':
      return 'מע״מ כלול בדמי השכירות';
    case 'not_charged':
      return 'ללא חיוב במע״מ';
    default:
      return 'טרם נקבע — נדרש אימות';
  }
}

/** User-facing VAT block for import/review (no booleans). */
export function buildVatPresentation(fields: AiLeaseExtractionFields): VatPresentation {
  const chargeMode = chargeModeFromFields(fields);
  const ratePercent = normalizeVatRateToPercent(
    typeof fields.vat_rate?.value === 'number' ? fields.vat_rate.value : null,
  );
  const monthly = typeof fields.monthly_rent?.value === 'number' ? fields.monthly_rent.value : null;

  let rentNet: number | null = null;
  let rentGross: number | null = null;
  let vatAmount: number | null = null;

  const effectiveMode =
    ratePercent === 0 && monthly != null ? 'not_charged' : chargeMode;

  if (monthly != null && ratePercent != null && effectiveMode !== 'not_charged') {
    const rate = ratePercent;
    if (effectiveMode === 'added_on_top') {
      rentNet = roundMoney(monthly);
      rentGross = grossFromNet(monthly, rate);
      vatAmount = roundMoney(rentGross - rentNet);
    } else if (effectiveMode === 'included_in_rent') {
      rentGross = roundMoney(monthly);
      rentNet = netFromGross(monthly, rate);
      vatAmount = roundMoney(rentGross - (rentNet ?? 0));
    }
  } else if (monthly != null && ratePercent === 0) {
    rentNet = roundMoney(monthly);
    rentGross = roundMoney(monthly);
    vatAmount = 0;
  }

  const outMode = ratePercent === 0 ? 'not_charged' : chargeMode;

  return {
    chargeMode: outMode,
    chargeModeLabelHe: vatChargeModeLabelHe(outMode),
    ratePercent,
    rateLabelHe: ratePercent != null ? formatVatRatePercentHe(ratePercent) : '—',
    rentNet,
    vatAmount,
    rentGross,
  };
}

export function formatIncludeVatForUser(value: boolean | null | undefined, display?: string | null): string {
  if (display?.trim()) return display.trim();
  if (value === true) return 'מע״מ כלול בדמי השכירות';
  if (value === false) return 'מע״מ בתוספת לדמי השכירות';
  return 'טרם נקבע — נדרש אימות';
}