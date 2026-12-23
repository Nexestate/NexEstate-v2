import type { AiLeaseExtraction } from './types';
import { formatIndexationValueHe } from './indexationPresentation';
import { detectRentContradictions } from './rentContradiction';

/** Parcel / block metadata must not appear as monetary escalation lines. */
export function monetaryRentScheduleText(value: string | null | undefined): string | null {
  if (!value) return null;
  const kept = String(value)
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part && !/^גוש\s+\d{3,6}/i.test(part) && !/^חלקות?\s+/i.test(part));
  return kept.length ? kept.join(' · ') : null;
}

export type RentBreakdownRow = {
  label: string;
  value: string;
  source: 'document' | 'inferred' | 'missing';
  note?: string;
};

/** Transparent commercial rent composition — never invent a final total without basis. */
export function buildCommercialRentBreakdown(extraction: AiLeaseExtraction): RentBreakdownRow[] {
  const f = extraction.fields;
  const rows: RentBreakdownRow[] = [];

  const push = (label: string, field: { value?: unknown; value_kind?: string } | undefined, format?: (v: unknown) => string) => {
    if (field?.value == null || field.value === '') {
      rows.push({ label, value: 'לא זוהה במסמך', source: 'missing' });
      return;
    }
    const kind = field.value_kind === 'inferred' ? 'inferred' : 'document';
    rows.push({
      label,
      value: format ? format(field.value) : String(field.value),
      source: kind,
      note: kind === 'inferred' ? 'נדרשת בדיקה מול המסמך' : undefined,
    });
  };

  push('שטח נטו (מ"ר)', f.net_area_sqm, (v) => `${v}`);
  push('שטח לחיוב / שכירות (מ"ר)', f.rent_area_sqm, (v) => `${v}`);
  if (f.shared_area_percent?.value != null) {
    push('שטחים משותפים (%)', f.shared_area_percent, (v) => `${v}%`);
  } else if (f.shared_area_sqm?.value != null) {
    push('שטחים משותפים (מ"ר)', f.shared_area_sqm);
  } else if (f.rent_schedule?.value && /%/.test(String(f.rent_schedule.value))) {
    const scheduleText = monetaryRentScheduleText(String(f.rent_schedule.value)) ?? String(f.rent_schedule.value);
    rows.push({
      label: 'תוספת שטחים משותפים',
      value: scheduleText.split('·')[0]?.trim() || scheduleText,
      source: 'document',
    });
  } else {
    rows.push({ label: 'תוספת שטחים משותפים', value: 'לא זוהה במסמך', source: 'missing' });
  }

  push('מחיר למ"ר', f.rent_per_sqm, (v) => `${Number(v).toLocaleString('he-IL')} ₪`);

  if (f.monthly_rent?.value_kind === 'inferred') {
    rows.push({
      label: 'דמי שכירות חודשיים (מחושב)',
      value: `${Number(f.monthly_rent.value).toLocaleString('he-IL')} ₪`,
      source: 'inferred',
      note: 'חישוב ממחיר למ"ר × שטח — לא סכום סופי ללא תוספות',
    });
  } else if (f.monthly_rent?.value != null) {
    push('דמי שכירות חודשיים', f.monthly_rent, (v) => `${Number(v).toLocaleString('he-IL')} ₪`);
  } else {
    rows.push({ label: 'דמי שכירות חודשיים', value: 'לא זוהה במסמך', source: 'missing' });
  }

  const scheduleMonetary = monetaryRentScheduleText(
    f.rent_schedule?.value != null ? String(f.rent_schedule.value) : null,
  );
  if (scheduleMonetary) {
    rows.push({
      label: 'מדרגות מחיר / הצמדות',
      value: scheduleMonetary,
      source: 'document',
    });
  } else if (f.indexation?.value) {
    rows.push({
      label: 'הצמדה',
      value:
        typeof f.indexation.value === 'object' && f.indexation.value !== null
          ? formatIndexationValueHe(f.indexation.value) || String(f.indexation.value)
          : String(f.indexation.value),
      source: 'document',
    });
  }

  const cadastral = [f.cadastral_gush?.value ? `גוש ${f.cadastral_gush.value}` : '', f.cadastral_plots?.value ? `חלקות ${f.cadastral_plots.value}` : '']
    .filter(Boolean)
    .join(' · ');
  if (cadastral) {
    rows.push({ label: 'גוש וחלקה (מטא-דאטה)', value: cadastral, source: 'document' });
  }

  if (f.vat_display?.value) {
    rows.push({ label: 'מע״מ', value: String(f.vat_display.value), source: 'document' });
  } else if (f.include_vat?.value === true) {
    rows.push({ label: 'מע״מ', value: 'כולל מע״מ', source: 'document' });
  } else if (f.include_vat?.value === false) {
    rows.push({ label: 'מע״מ', value: 'בתוספת מע״מ', source: 'document' });
  } else {
    rows.push({ label: 'מע״מ', value: 'לא זוהה במסמך', source: 'missing' });
  }

  rows.push({
    label: 'סכום חודשי סופי',
    value: 'לא זוהה במפורש — יש לאמת מול ניסוח דמי השכירות',
    source: 'missing',
    note:
      f.monthly_rent?.value_kind === 'inferred'
        ? 'לא מוצג כערך חולץ מהחוזה'
        : undefined,
  });

  for (const contradiction of detectRentContradictions(f)) {
    rows.push({
      label: 'סתירה לבדיקה',
      value: contradiction.summaryHe,
      source: 'document',
      note: contradiction.sourcesHe.join(' | '),
    });
  }

  return rows;
}