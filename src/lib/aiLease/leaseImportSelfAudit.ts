import { detectPeriodConflict } from './leaseReplacementPreview';
import { roundMoney } from './moneyAmount';
import { detectRentContradictions } from './rentContradiction';
import type { AiLeaseExtractionFields } from './types';

export type SelfAuditTier = 'verified' | 'review' | 'decision';

export type SelfAuditItem = {
  id: string;
  tier: SelfAuditTier;
  titleHe: string;
  bodyHe: string;
  fieldKeys?: string[];
  sourcesHe?: string[];
};

export type LeaseImportSelfAudit = {
  verified: SelfAuditItem[];
  review: SelfAuditItem[];
  decisions: SelfAuditItem[];
};

function num(field: { value?: number | null } | undefined): number | null {
  return typeof field?.value === 'number' && Number.isFinite(field.value) ? field.value : null;
}

function pushUnique(list: SelfAuditItem[], item: SelfAuditItem) {
  if (list.some((row) => row.id === item.id)) return;
  list.push(item);
}

/** Deterministic cross-checks — no AI, no silent fixes. */
export function runLeaseImportSelfAudit(input: {
  fields: AiLeaseExtractionFields;
  catalog?: {
    unitAreaSqm?: number | null;
    previousLeaseEndYmd?: string | null;
    newStartYmd?: string | null;
  };
}): LeaseImportSelfAudit {
  const { fields } = input;
  const verified: SelfAuditItem[] = [];
  const review: SelfAuditItem[] = [];
  const decisions: SelfAuditItem[] = [];

  const monthly = num(fields.monthly_rent);
  const annual = num(fields.annual_rent);
  if (monthly != null && annual != null) {
    const impliedAnnual = roundMoney(monthly * 12);
    if (Math.abs(impliedAnnual - annual) < 1) {
      pushUnique(verified, {
        id: 'rent_monthly_annual',
        tier: 'verified',
        titleHe: 'דמי שכירות חודשיים ושנתיים',
        bodyHe: `${monthly} ₪ לחודש × 12 = ${impliedAnnual} ₪ לשנה — עקבי עם ${annual} ₪ במסמך.`,
        fieldKeys: ['monthly_rent', 'annual_rent'],
      });
    } else {
      pushUnique(decisions, {
        id: 'rent_monthly_annual_mismatch',
        tier: 'decision',
        titleHe: 'סתירה בין שכירות חודשית לשנתית',
        bodyHe: `${monthly} × 12 = ${impliedAnnual} ₪, ובמסמך מופיע ${annual} ₪ לשנה. לא נבחר אוטומטית איזה נתון לשמור.`,
        fieldKeys: ['monthly_rent', 'annual_rent'],
      });
    }
  }

  for (const row of detectRentContradictions(fields)) {
    pushUnique(decisions, {
      id: `rent_${row.kind}`,
      tier: 'decision',
      titleHe: 'סתירה בתנאים כספיים',
      bodyHe: row.summaryHe,
      sourcesHe: row.sourcesHe,
      fieldKeys: ['monthly_rent', 'rent_per_sqm', 'gross_area_sqm', 'net_area_sqm', 'rent_area_sqm'],
    });
  }

  const net = num(fields.net_area_sqm);
  const gross = num(fields.gross_area_sqm);
  const sharedPct = num(fields.shared_area_percent);
  const sharedSqm = num(fields.shared_area_sqm);
  const computedShared =
    sharedSqm ??
    (net != null && sharedPct != null ? roundMoney((net * sharedPct) / 100) : null);
  if (net != null && computedShared != null && gross != null) {
    const sum = roundMoney(net + computedShared);
    if (Math.abs(sum - gross) < 0.05) {
      pushUnique(verified, {
        id: 'area_net_shared_gross',
        tier: 'verified',
        titleHe: 'שטחים נטו, משותף וברוטו',
        bodyHe: `${net} + ${computedShared} מ״ר משותף = ${sum} מ״ר — תואם ברוטו במסמך (${gross} מ״ר).`,
        fieldKeys: ['net_area_sqm', 'shared_area_sqm', 'shared_area_percent', 'gross_area_sqm'],
      });
    } else {
      pushUnique(decisions, {
        id: 'area_net_shared_gross_mismatch',
        tier: 'decision',
        titleHe: 'שטחים אינם מסתכמים לברוטו',
        bodyHe: `${net} מ״ר נטו + ${computedShared} מ״ר משותף = ${sum} מ״ר, לעומת ברוטו ${gross} מ״ר במסמך. ייתכן שבסיס החישוב שונה (שטח לחיוב / משותף מחושב אחרת) — לא שינינו נתונים.`,
        fieldKeys: ['net_area_sqm', 'shared_area_sqm', 'shared_area_percent', 'gross_area_sqm', 'rent_area_sqm'],
      });
    }
  } else if (net != null && gross != null && net !== gross) {
    pushUnique(review, {
      id: 'area_net_vs_gross',
      tier: 'review',
      titleHe: 'נטו וברוטו שונים',
      bodyHe: `נטו ${net} מ״ר, ברוטו ${gross} מ״ר — ודאו מהו שטח החיוב לפני שמירה.`,
      fieldKeys: ['net_area_sqm', 'gross_area_sqm', 'rent_area_sqm'],
    });
  }

  const catalogArea = input.catalog?.unitAreaSqm;
  if (catalogArea != null && gross != null && Math.abs(catalogArea - gross) >= 0.5) {
    pushUnique(review, {
      id: 'catalog_unit_area',
      tier: 'review',
      titleHe: 'שטח יחידה במערכת שונה מהמסמך',
      bodyHe: `במערכת: ${catalogArea} מ״ר. במסמך (ברוטו): ${gross} מ״ר. לא עודכן שטח היחידה אוטומטית.`,
      fieldKeys: ['gross_area_sqm', 'net_area_sqm'],
    });
  }

  const prevEnd = input.catalog?.previousLeaseEndYmd ?? null;
  const newStart =
    input.catalog?.newStartYmd ??
    (typeof fields.start_date?.value === 'string' ? fields.start_date.value.slice(0, 10) : null);
  if (prevEnd && newStart) {
    const period = detectPeriodConflict(prevEnd, newStart);
    if (period.kind === 'overlap') {
      pushUnique(decisions, {
        id: 'lease_overlap',
        tier: 'decision',
        titleHe: 'חפיפת תקופות שכירות',
        bodyHe: `${period.messageHe} החוזה הקודם לא ייסגר אוטומטית.`,
        fieldKeys: ['start_date', 'end_date'],
      });
    } else if (newStart > new Date().toISOString().slice(0, 10)) {
      pushUnique(review, {
        id: 'future_lease',
        tier: 'review',
        titleHe: 'חוזה עתידי',
        bodyHe: 'תחילת השכירות בעתיד — השוכר הפעיל יישאר עד מועד ההפעלה (לא מוחלפים נתונים פעילים).',
        fieldKeys: ['start_date'],
      });
    } else if (period.kind === 'none') {
      pushUnique(verified, {
        id: 'lease_period_chain',
        tier: 'verified',
        titleHe: 'רצף תקופות',
        bodyHe: `סיום קודם ${prevEnd}, תחילה חדשה ${newStart} — ללא חפיפה.`,
        fieldKeys: ['start_date', 'end_date'],
      });
    }
  }

  return { verified, review, decisions };
}

/** Synthetic fixture mirroring a production case (no private document text). */
export function syntheticProductionScenarioFields(): AiLeaseExtractionFields {
  return {
    net_area_sqm: { value: 90, source_page: 1, confidence: 0.9 },
    gross_area_sqm: { value: 100, source_page: 1, confidence: 0.9 },
    shared_area_percent: { value: 15, source_page: 1, confidence: 0.85 },
    shared_area_sqm: { value: 13.5, source_page: 1, confidence: 0.85, value_kind: 'inferred' },
    rent_per_sqm: { value: 25, source_page: 1, confidence: 0.9 },
    monthly_rent: { value: 2000, source_page: 1, confidence: 0.95 },
    annual_rent: { value: 24000, source_page: 1, confidence: 0.9 },
    include_vat: { value: false, source_page: 1, confidence: 0.8 },
    vat_display: { value: 'בתוספת מע״מ', source_page: 1, confidence: 0.8 },
    start_date: { value: '2027-02-01', source_page: 1, confidence: 0.95 },
    end_date: { value: '2028-01-31', source_page: 1, confidence: 0.95 },
  } as AiLeaseExtractionFields;
}