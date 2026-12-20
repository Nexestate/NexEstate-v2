import { buildVatPresentation } from '../vatPresentation';
import { formatVatRatePercentHe, israelVatRatePercentOn } from '../vatRates';
import type { CatalogPrefillSlice } from './leaseImportCatalogPrefill';
import type { AiLeaseExtraction } from './types';

export type InferenceDataSource = 'document' | 'system' | 'computed' | 'inferred';

export type InferenceInputLine = {
  labelHe: string;
  value: string;
  source: InferenceDataSource;
};

export type LeaseInferenceLine = {
  id: string;
  labelHe: string;
  formulaHe: string;
  inputs: InferenceInputLine[];
  periodLabelHe?: string;
  assumptionsHe?: string;
  resultDisplay: string;
  requiresUserApproval: boolean;
  explicitInContract: boolean;
};

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return null;
}

function fieldStr(extraction: AiLeaseExtraction, key: keyof AiLeaseExtraction['fields']): string | null {
  const f = extraction.fields[key];
  if (!f || typeof f !== 'object' || !('value' in f)) return null;
  const v = f.value;
  if (v == null || v === '') return null;
  return String(v);
}

function fieldNum(extraction: AiLeaseExtraction, key: keyof AiLeaseExtraction['fields']): number | null {
  const f = extraction.fields[key];
  if (!f || typeof f !== 'object' || !('value' in f)) return null;
  return num(f.value);
}

function kind(extraction: AiLeaseExtraction, key: keyof AiLeaseExtraction['fields']): 'extracted' | 'inferred' | 'manual' {
  const f = extraction.fields[key];
  if (f && typeof f === 'object' && 'value_kind' in f && f.value_kind === 'inferred') return 'inferred';
  if (f && typeof f === 'object' && 'value_kind' in f && f.value_kind === 'corrected') return 'manual';
  return 'extracted';
}

/** Build explainable computed lines — never presented as explicit contract text. */
export function buildLeaseInferences(
  extraction: AiLeaseExtraction,
  catalogSlice?: CatalogPrefillSlice,
): LeaseInferenceLine[] {
  const lines: LeaseInferenceLine[] = [];
  const net = fieldNum(extraction, 'net_area_sqm');
  const gross = fieldNum(extraction, 'gross_area_sqm');
  const shared = fieldNum(extraction, 'shared_area_sqm');
  const rentArea = fieldNum(extraction, 'rent_area_sqm');
  const perSqm = fieldNum(extraction, 'rent_per_sqm');
  const monthlyExplicit = fieldNum(extraction, 'monthly_rent');
  const start = fieldStr(extraction, 'start_date');
  const end = fieldStr(extraction, 'end_date');

  if (net != null) {
    lines.push({
      id: 'net_area',
      labelHe: 'שטח נטו',
      formulaHe: 'ערך מפורש או מזוהה במסמך',
      inputs: [{ labelHe: 'שטח נטו', value: `${net} מ״ר`, source: 'document' }],
      resultDisplay: `${net} מ״ר`,
      requiresUserApproval: kind(extraction, 'net_area_sqm') === 'inferred',
      explicitInContract: kind(extraction, 'net_area_sqm') !== 'inferred',
    });
  }

  const schedule = fieldStr(extraction, 'rent_schedule') ?? '';
  const sharedPctMatch = schedule.match(/(\d{1,2})\s*%\s*שטחים משותפים/) ?? schedule.match(/בתוספת\s*(\d{1,2})\s*%/);
  if (sharedPctMatch && net != null && shared == null) {
    const pct = Number(sharedPctMatch[1]);
    if (pct > 0 && pct < 50) {
      const add = Math.round((net * pct) / 100);
      lines.push({
        id: 'shared_from_pct',
        labelHe: 'שטחים משותפים (מחושב)',
        formulaHe: 'שטח נטו × אחוז שטחים משותפים ÷ 100',
        inputs: [
          { labelHe: 'שטח נטו', value: `${net} מ״ר`, source: 'document' },
          { labelHe: 'אחוז במסמך', value: `${pct}%`, source: 'document' },
        ],
        assumptionsHe: 'מבוסס על ניסוח אחוז במסמך — לא שטח מפורש',
        resultDisplay: `${add} מ״ר`,
        requiresUserApproval: true,
        explicitInContract: false,
      });
    }
  } else if (shared != null) {
    lines.push({
      id: 'shared_area',
      labelHe: 'שטחים משותפים',
      formulaHe: kind(extraction, 'shared_area_sqm') === 'inferred' ? 'הסקה מנתוני מסמך' : 'ערך במסמך',
      inputs: [{ labelHe: 'שטח משותף', value: `${shared} מ״ר`, source: kind(extraction, 'shared_area_sqm') === 'inferred' ? 'inferred' : 'document' }],
      resultDisplay: `${shared} מ״ר`,
      requiresUserApproval: kind(extraction, 'shared_area_sqm') === 'inferred',
      explicitInContract: kind(extraction, 'shared_area_sqm') !== 'inferred',
    });
  }

  if (gross != null) {
    lines.push({
      id: 'gross_area',
      labelHe: 'שטח ברוטו',
      formulaHe: 'ערך במסמך (לא מסווג אוטומטית כשטח לחיוב)',
      inputs: [{ labelHe: 'שטח ברוטו', value: `${gross} מ״ר`, source: 'document' }],
      resultDisplay: `${gross} מ״ר`,
      requiresUserApproval: false,
      explicitInContract: true,
    });
  }

  const chargeBase =
    rentArea != null ? rentArea : net != null && shared != null ? net + shared : net;
  if (perSqm != null && chargeBase != null && monthlyExplicit == null) {
    const monthly = Math.round(perSqm * chargeBase);
    lines.push({
      id: 'monthly_from_sqm',
      labelHe: 'דמי שכירות חודשיים (מחושב)',
      formulaHe: 'מחיר למ״ר × שטח לחיוב',
      inputs: [
        { labelHe: 'מחיר למ״ר', value: `${perSqm} ₪`, source: 'document' },
        {
          labelHe: 'שטח לחיוב',
          value: `${chargeBase} מ״ר`,
          source: rentArea != null ? 'document' : 'computed',
        },
      ],
      assumptionsHe: rentArea == null ? 'שטח לחיוב = נטו + משותף רק אם שני הערכים קיימים במסמך' : undefined,
      resultDisplay: `₪${monthly.toLocaleString('he-IL')}`,
      requiresUserApproval: true,
      explicitInContract: false,
    });
    lines.push({
      id: 'annual_from_monthly',
      labelHe: 'דמי שכירות שנתיים (מחושב)',
      formulaHe: 'דמי שכירות חודשיים × 12',
      inputs: [{ labelHe: 'חודשי', value: `₪${monthly.toLocaleString('he-IL')}`, source: 'computed' }],
      resultDisplay: `₪${(monthly * 12).toLocaleString('he-IL')}`,
      requiresUserApproval: true,
      explicitInContract: false,
    });
  } else if (monthlyExplicit != null) {
    lines.push({
      id: 'monthly_explicit',
      labelHe: 'דמי שכירות חודשיים',
      formulaHe: kind(extraction, 'monthly_rent') === 'inferred' ? 'הסקה ממחיר למ״ר × שטח' : 'ערך במסמך',
      inputs: [{ labelHe: 'חודשי', value: `₪${monthlyExplicit.toLocaleString('he-IL')}`, source: kind(extraction, 'monthly_rent') === 'inferred' ? 'inferred' : 'document' }],
      resultDisplay: `₪${monthlyExplicit.toLocaleString('he-IL')}`,
      requiresUserApproval: kind(extraction, 'monthly_rent') === 'inferred',
      explicitInContract: kind(extraction, 'monthly_rent') !== 'inferred',
    });
  }

  const vat = buildVatPresentation(extraction.fields);
  const chargeDate = start ?? new Date().toISOString().slice(0, 10);
  const scheduleRate =
    vat.ratePercent ?? (vat.chargeMode !== 'not_charged' ? israelVatRatePercentOn(chargeDate) : null);
  if (vat.chargeMode !== 'needs_verification' || scheduleRate != null) {
    lines.push({
      id: 'vat_summary',
      labelHe: 'מע״מ',
      formulaHe: vat.vatAmount != null ? 'סכום חודשי × שיעור מע״מ' : 'אופן חיוב לפי ניסוח במסמך',
      inputs: [
        { labelHe: 'אופן חיוב', value: vat.chargeModeLabelHe, source: 'document' },
        {
          labelHe: 'שיעור',
          value: scheduleRate != null ? formatVatRatePercentHe(scheduleRate) : vat.rateLabelHe,
          source: vat.ratePercent != null ? 'document' : 'computed',
        },
      ],
      periodLabelHe: chargeDate ? `מועד חיוב לפי תחילת שכירות ${chargeDate}` : undefined,
      resultDisplay: vat.rentGross != null ? `כולל מע״מ: ₪${vat.rentGross.toLocaleString('he-IL')}` : vat.chargeModeLabelHe,
      requiresUserApproval: vat.chargeMode === 'needs_verification',
      explicitInContract: false,
    });
  }

  if (kind(extraction, 'end_date') === 'inferred' && end && start) {
    lines.push({
      id: 'end_from_term',
      labelHe: 'תאריך סיום (מחושב)',
      formulaHe: 'תחילת שכירות + תקופה שזוהתה במסמך',
      inputs: [
        { labelHe: 'תחילה', value: start, source: 'document' },
        { labelHe: 'סיום מחושב', value: end, source: 'inferred' },
      ],
      assumptionsHe: extraction.fields.end_date?.source_snippet ?? 'נדרש אימות מול נוסח התקופה',
      resultDisplay: end,
      requiresUserApproval: true,
      explicitInContract: false,
    });
  }

  const guaranteeMonths = schedule.match(/(\d{1,2})\s*חודשי\s*שכירות/i);
  const monthlyForGuarantee = monthlyExplicit ?? (perSqm != null && chargeBase != null ? Math.round(perSqm * chargeBase) : null);
  if (guaranteeMonths && monthlyForGuarantee != null && fieldNum(extraction, 'guarantee_amount') == null) {
    const months = Number(guaranteeMonths[1]);
    const amount = Math.round(monthlyForGuarantee * months);
    lines.push({
      id: 'guarantee_from_months',
      labelHe: 'ערבות (הצעה מחושבת)',
      formulaHe: 'דמי שכירות חודשיים × מספר חודשים במסמך',
      inputs: [
        { labelHe: 'חודשים במסמך', value: String(months), source: 'document' },
        { labelHe: 'דמי שכירות', value: `₪${monthlyForGuarantee}`, source: 'computed' },
      ],
      assumptionsHe: 'לא מאשר תשלום או קבלת ערבות בפועל',
      resultDisplay: `₪${amount.toLocaleString('he-IL')} (להצעה בלבד)`,
      requiresUserApproval: true,
      explicitInContract: false,
    });
  }

  if (catalogSlice?.lease?.start_date && start && catalogSlice.lease.start_date !== start) {
    lines.push({
      id: 'active_vs_document_start',
      labelHe: 'תקופה פעילה במערכת מול מסמך',
      formulaHe: 'השוואה — ללא החלפה אוטומטית',
      inputs: [
        { labelHe: 'תחילה במסמך', value: start, source: 'document' },
        { labelHe: 'תחילה בחוזה פעיל', value: catalogSlice.lease.start_date, source: 'system' },
      ],
      resultDisplay: 'נדרשת בחירת סוג ייבוא',
      requiresUserApproval: true,
      explicitInContract: false,
    });
  }

  void extraction;
  return lines;
}