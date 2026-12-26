import { roundMoney } from './moneyAmount';
import type { AiLeaseExtractionFields } from './types';
import {
  findOverrideClauses,
  indexLeaseDocumentText,
  searchDocumentContext,
  type LeaseDocumentIndex,
} from './leaseDocumentIndex';

export type ClauseResolution = {
  contradictionId: string;
  resolved: boolean;
  titleHe: string;
  explanationHe: string;
  sourcePage?: number;
  sourceSnippet?: string;
  evidence: 'explicit_clause' | 'context' | 'none';
};

function num(field: { value?: number | null } | undefined): number | null {
  return typeof field?.value === 'number' && Number.isFinite(field.value) ? field.value : null;
}

function snippetAround(text: string, max = 220): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function resolveRentOverride(fields: AiLeaseExtractionFields, index: LeaseDocumentIndex): ClauseResolution | null {
  const rate = num(fields.rent_per_sqm);
  const area =
    num(fields.gross_area_sqm) ?? num(fields.rent_area_sqm) ?? num(fields.net_area_sqm);
  const agreed = num(fields.monthly_rent);
  if (rate == null || area == null || agreed == null) return null;
  const computed = roundMoney(rate * area);
  if (Math.abs(computed - agreed) < 1) return null;

  const overrides = findOverrideClauses(index);
  const rentClause = overrides.find((c) => /דמי\s*השכירות|שכירות|סכום/i.test(c.text));
  const fullHit = searchDocumentContext(index, /יעמדו|יעמוד|יסוכם|מוסכם.*(ש"ח|₪)/i).find((c) =>
    new RegExp(`\\b${agreed}\\b`).test(c.text.replace(/,/g, '')),
  );
  const hit = rentClause ?? fullHit;
  if (!hit) {
    return {
      contradictionId: 'rent_rate_area_vs_agreed',
      resolved: false,
      titleHe: 'מחיר למ״ר מול סכום מוסכם',
      explanationHe: `חישוב ${rate}×${area}=${computed} שונה מ-${agreed} ₪. לא נמצא סעיף גובר במסמך המאונדקס.`,
      evidence: 'none',
    };
  }

  const explainsOverride = /על\s*אף|למרות|בכל\s*מקרה|יחולו|יעמדו|סכום\s*מוסכם/i.test(hit.text);
  const mentionsAgreed =
    new RegExp(String(agreed).replace(/\./g, '\\.')).test(hit.text.replace(/,/g, '')) ||
    new RegExp(String(Math.round(agreed))).test(hit.text.replace(/,/g, ''));
  if (!explainsOverride || !mentionsAgreed) {
    return {
      contradictionId: 'rent_rate_area_vs_agreed',
      resolved: false,
      titleHe: 'מחיר למ״ר מול סכום מוסכם',
      explanationHe: 'נמצאו סעיפי סכום, אך ללא ניסוח גובר ברור — נדרשת החלטה.',
      sourcePage: hit.page,
      sourceSnippet: snippetAround(hit.text),
      evidence: 'context',
    };
  }

  return {
    contradictionId: 'rent_rate_area_vs_agreed',
    resolved: true,
    titleHe: 'סכום מוסכם גובר על תעריף למ״ר',
    explanationHe: `במסמך מפורש שדמי השכירות המוסכמים (${agreed} ₪) גוברים על חישוב ${rate} ₪×${area} מ״ר (= ${computed} ₪). לא שינינו את הסכום המפורש.`,
    sourcePage: hit.page,
    sourceSnippet: snippetAround(hit.text),
    evidence: 'explicit_clause',
  };
}

function resolveAreaBasis(fields: AiLeaseExtractionFields, index: LeaseDocumentIndex): ClauseResolution | null {
  const net = num(fields.net_area_sqm);
  const gross = num(fields.gross_area_sqm);
  const sharedPct = num(fields.shared_area_percent);
  const sharedSqm = num(fields.shared_area_sqm);
  const computedShared =
    sharedSqm ?? (net != null && sharedPct != null ? roundMoney((net * sharedPct) / 100) : null);
  if (net == null || gross == null || computedShared == null) return null;
  const sum = roundMoney(net + computedShared);
  if (Math.abs(sum - gross) < 0.05) return null;

  const billing = searchDocumentContext(
    index,
    /שטח\s*לחיוב|שטח\s*ברוטו|שטחים\s*משותפים|בסיס\s*החישוב|שטח\s*נטו/i,
  )[0];
  if (billing) {
  const labelsNet = /נטו/i.test(billing.text) && /ברוטו/i.test(billing.text);
    return {
      contradictionId: 'area_net_shared_gross_mismatch',
      resolved: true,
      titleHe: 'הסבר שטחים במסמך',
      explanationHe: labelsNet
        ? `במסמך מופרדים נטו, משותף וברוטו/לחיוב — ${net}+${computedShared}≠${gross} אינו סתירה אם ברוטו הוא בסיס חיוב אחר. לא עודכנו שדות אוטומטית.`
        : `נמצא סעיף שטחים במסמך שמסביר כי ברוטו/לחיוב עשוי להיות שונה מסכום נטו+משותף. נדרש לבחור ידנית שטח לחיוב אם רלוונטי.`,
      sourcePage: billing.page,
      sourceSnippet: snippetAround(billing.text),
      evidence: 'explicit_clause',
    };
  }

  return {
    contradictionId: 'area_net_shared_gross_mismatch',
    resolved: false,
    titleHe: 'שטחים אינם מסתכמים',
    explanationHe: `${net}+${computedShared}≠${gross} מ״ר ולא נמצא סעיף המבהיר את בסיס החישוב.`,
    evidence: 'none',
  };
}

/** Attempt to explain contradictions using the indexed full text before escalating to the user. */
export function resolveLeaseContradictionsFromDocument(input: {
  documentText?: string | null;
  fields: AiLeaseExtractionFields;
}): ClauseResolution[] {
  const index = indexLeaseDocumentText(input.documentText);
  if (!index) return [];
  const out: ClauseResolution[] = [];
  const rent = resolveRentOverride(input.fields, index);
  if (rent) out.push(rent);
  const area = resolveAreaBasis(input.fields, index);
  if (area) out.push(area);
  return out;
}