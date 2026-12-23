import { roundMoney } from './moneyAmount';
import type { AiLeaseExtractionFields } from './types';

export type RentContradiction = {
  kind: 'rate_area_vs_agreed' | 'vat_wording';
  summaryHe: string;
  sourcesHe: string[];
};

function num(field: { value?: number | null } | undefined): number | null {
  return typeof field?.value === 'number' && Number.isFinite(field.value) ? field.value : null;
}

function sourceOf(label: string, field: { source_clause?: string; source_page?: number; source_snippet?: string } | undefined): string {
  const clause = field?.source_clause ? `סעיף ${field.source_clause}` : null;
  const page = field?.source_page ? `עמוד ${field.source_page}` : null;
  const snippet = field?.source_snippet ? `«${field.source_snippet}»` : null;
  return [label, clause, page, snippet].filter(Boolean).join(' · ');
}

/** Show disagreements. Never rewrite the agreed monthly amount. */
export function detectRentContradictions(fields: AiLeaseExtractionFields): RentContradiction[] {
  const out: RentContradiction[] = [];
  const rate = num(fields.rent_per_sqm);
  const area = num(fields.gross_area_sqm) ?? num(fields.rent_area_sqm) ?? num(fields.net_area_sqm);
  const agreed = num(fields.monthly_rent);
  if (rate != null && area != null && agreed != null && area > 0) {
    const computed = roundMoney(rate * area);
    if (Math.abs(computed - agreed) >= 1) {
      out.push({
        kind: 'rate_area_vs_agreed',
        summaryHe: `סתירה: ${rate} ₪ למ״ר × ${area} מ״ר = ${computed} ₪, והסכום המוסכם במסמך הוא ${agreed} ₪. הסכום המוסכם לא שונה.`,
        sourcesHe: [
          sourceOf('מחיר למ״ר', fields.rent_per_sqm),
          sourceOf('שטח', fields.gross_area_sqm ?? fields.rent_area_sqm ?? fields.net_area_sqm),
          sourceOf('סכום מוסכם', fields.monthly_rent),
        ],
      });
    }
  }

  const display = String(fields.vat_display?.value ?? '');
  const snippet = String(fields.monthly_rent?.source_snippet ?? fields.include_vat?.source_snippet ?? '');
  if (/כולל/.test(display) && /\+\s*מע|בתוספת\s*מע/.test(snippet)) {
    out.push({
      kind: 'vat_wording',
      summaryHe: 'סתירה בניסוח המע״מ בין תצוגת השדה לסעיף דמי השכירות. יש לאמת מול המסמך.',
      sourcesHe: [sourceOf('מע״מ', fields.vat_display), sourceOf('דמי שכירות', fields.monthly_rent)],
    });
  }
  if (/בתוספת|לא כולל/.test(display) && /כולל\s*מע/.test(snippet) && !/\+\s*מע|בתוספת\s*מע/.test(snippet)) {
    out.push({
      kind: 'vat_wording',
      summaryHe: 'סתירה בניסוח המע״מ בין תצוגת השדה לסעיף דמי השכירות. יש לאמת מול המסמך.',
      sourcesHe: [sourceOf('מע״מ', fields.vat_display), sourceOf('דמי שכירות', fields.monthly_rent)],
    });
  }
  return out;
}
