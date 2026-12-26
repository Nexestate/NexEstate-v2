import type { WorkbenchFieldRow } from './leaseImportWorkbenchModel';
import type { AiLeaseExtraction } from './types';
import { isDocumentImplicitlyVerified } from './leaseImportDocumentVerification';
import { isValidIsraeliCompanyId } from './israeliCompanyId';
import { isLeaseDateKey } from './leaseImportDisplayFormat';

/** What the user decided about one field in the review step. Automatic detection is never stored here. */
export type FieldReviewStatus = 'confirmed' | 'not_in_contract' | 'not_relevant';

export type FieldReviewDecision = {
  status: FieldReviewStatus;
  /** Displayed value the user confirmed — a later different value voids the confirmation. */
  value?: string;
  decidedAt: number;
};

export type FieldReviewState = Partial<Record<string, FieldReviewDecision>>;

export type ReviewBlockerKind = 'missing' | 'conflict' | 'confirm' | 'existing_lease';

export type ReviewBlocker = {
  key: string;
  labelHe: string;
  kind: ReviewBlockerKind;
  reasonHe: string;
  documentValue: string | null;
  systemValue: string | null;
  alternateValues: string[];
  sourcePage?: number;
  sourceSnippet?: string;
  /** "Not in the contract" is only offered when the business action can proceed without the value. */
  allowNotInContract: boolean;
};

export type ReviewGate = {
  canContinue: boolean;
  blockers: ReviewBlocker[];
  /** Non-blocking fields worth a look (Tier B). */
  recommended: WorkbenchFieldRow[];
  approvedKeys: string[];
  counts: { identified: number; needsDecision: number; missingRequired: number; approved: number };
  blockReasonHe: string | null;
};

export type IdentityCheck = { key: string; labelHe: string; value: string; reasonHe: string };

/**
 * Identifiers whose check digit fails are never auto-corrected; the user confirms them against the
 * document or types the right number. Keys are prefixed `tenant.` so saves go to the tenant hint.
 */
export function tenantIdentityChecks(hint: {
  company_number?: string | null;
  id_number?: string | null;
}): IdentityCheck[] {
  const checks: IdentityCheck[] = [];
  const company = (hint.company_number ?? '').replace(/\D/g, '');
  if (company && !isValidIsraeliCompanyId(company)) {
    checks.push({
      key: 'tenant.company_number',
      labelHe: 'ח.פ. השוכר',
      value: company,
      reasonHe:
        company.length === 9
          ? 'ספרת הביקורת של המספר אינה תקינה — כנראה טעות קריאה. השוו למסמך ותקנו.'
          : 'המספר אינו בן 9 ספרות. השוו למסמך ותקנו.',
    });
  }
  const id = (hint.id_number ?? '').replace(/\D/g, '');
  if (id && !isValidIsraeliCompanyId(id.padStart(9, '0'))) {
    checks.push({
      key: 'tenant.id_number',
      labelHe: 'ת.ז. השוכר',
      value: id,
      reasonHe: 'ספרת הביקורת של תעודת הזהות אינה תקינה. השוו למסמך ותקנו.',
    });
  }
  return checks;
}

/** Never approved in bulk: identifiers, money amounts, rates and dates always get an individual look. */
const NO_BULK_APPROVE = new Set([
  'landlord_company_number',
  'monthly_rent',
  'annual_rent',
  'rent_per_sqm',
  'deposit',
  'guarantee_amount',
  'promissory_note',
  'management_fee',
  'extra_payments',
  'arnona',
  'vat_rate',
  'vat_display',
  'index_base',
  'rent_schedule',
  'discounts',
  'net_area_sqm',
  'gross_area_sqm',
  'shared_area_sqm',
  'rent_area_sqm',
]);

/**
 * Recommended rows that may be approved together: read from the document with a located source,
 * no competing reading and no system disagreement, not computed, and not a sensitive field.
 */
export function bulkApprovableRows(recommended: WorkbenchFieldRow[]): WorkbenchFieldRow[] {
  return recommended.filter(
    (r) =>
      r.source === 'document' &&
      r.hasDocumentValue &&
      !r.conflict &&
      !r.alternateValues?.length &&
      r.sourcePage != null &&
      Boolean(r.sourceSnippet) &&
      !NO_BULK_APPROVE.has(r.key) &&
      !isLeaseDateKey(r.key),
  );
}

/** Without these the lease record cannot be created; everything else may be marked "not in the contract". */
const HARD_REQUIRED = new Set(['start_date', 'monthly_rent']);

function realValue(v: string | null | undefined): string | null {
  const t = (v ?? '').trim();
  return t && t !== '—' ? t : null;
}

export function decisionIsValid(decision: FieldReviewDecision | undefined, row: WorkbenchFieldRow): boolean {
  if (!decision) return false;
  if (decision.status === 'confirmed') {
    const shown = realValue(row.displayValue);
    return Boolean(shown) && (decision.value == null || decision.value === shown);
  }
  // "Not in contract" stops applying once a value appears for the field.
  return !row.hasDocumentValue;
}

function blockerFor(row: WorkbenchFieldRow): ReviewBlocker | null {
  const base = {
    key: row.key,
    labelHe: row.labelHe,
    documentValue: realValue(row.documentValue),
    systemValue: realValue(row.systemValue),
    alternateValues: row.alternateValues ?? [],
    sourcePage: row.sourcePage,
    sourceSnippet: row.sourceSnippet,
    allowNotInContract: !HARD_REQUIRED.has(row.key),
  };
  if (row.alternateValues?.length) {
    return { ...base, kind: 'conflict', reasonHe: 'קריאות שונות של המסמך מצאו ערכים שונים — בחרו את הנכון.' };
  }
  if (row.conflict && base.systemValue && base.documentValue) {
    return { ...base, kind: 'conflict', reasonHe: 'הערך במסמך שונה מהערך הקיים במערכת.' };
  }
  if (!row.critical) return null;
  if (row.empty) {
    return {
      ...base,
      kind: 'missing',
      reasonHe:
        row.key === 'unit_number'
          ? 'מספר יחידה לא מופיע בחוזה. בחרו יחידה קיימת במערכת — אין צורך להמציא מספר מהמסמך.'
          : 'נתון נדרש שלא נמצא במסמך.',
    };
  }
  if (row.hasDocumentValue && row.source === 'inferred') {
    return { ...base, kind: 'confirm', reasonHe: 'הערך חושב ולא נכתב במפורש בחוזה — אשרו או תקנו.' };
  }
  if (row.hasDocumentValue && row.needsReview) {
    return { ...base, kind: 'confirm', reasonHe: 'הזיהוי לא ודאי — השוו למסמך ואשרו.' };
  }
  return null;
}

export function buildReviewGate(input: {
  rows: WorkbenchFieldRow[];
  review: FieldReviewState;
  extraction?: AiLeaseExtraction;
  documentText?: string | null;
  existingLeasePending?: Array<{ key: string; labelHe: string }>;
  identityChecks?: IdentityCheck[];
  unitSelection?: { required: boolean; selectedUnitId: string | null; selectedUnitLabel: string | null };
}): ReviewGate {
  const blockers: ReviewBlocker[] = [];
  const recommended: WorkbenchFieldRow[] = [];
  const approvedKeys: string[] = [];

  for (const row of input.rows) {
    const decision = input.review[row.key];
    if (
      input.extraction &&
      isDocumentImplicitlyVerified(input.extraction, row, input.documentText) &&
      !decision
    ) {
      approvedKeys.push(row.key);
      continue;
    }
    if (decisionIsValid(decision, row)) {
      approvedKeys.push(row.key);
      continue;
    }
    if (decision?.status === 'confirmed' && row.hasDocumentValue) {
      const base = {
        key: row.key,
        labelHe: row.labelHe,
        kind: 'confirm' as const,
        reasonHe: 'הערך עודכן מאז האישור — אשרו את הערך הנוכחי או ערכו שוב.',
        documentValue: realValue(row.documentValue),
        systemValue: realValue(row.systemValue),
        alternateValues: row.alternateValues ?? [],
        sourcePage: row.sourcePage,
        sourceSnippet: row.sourceSnippet,
        allowNotInContract: !HARD_REQUIRED.has(row.key),
      };
      blockers.push(base);
      continue;
    }
    const blocker = blockerFor(row);
    if (blocker) {
      blockers.push(blocker);
    } else if (!row.critical && row.hasDocumentValue && (row.needsReview || row.source === 'inferred')) {
      recommended.push(row);
    }
  }

  for (const check of input.identityChecks ?? []) {
    const decision = input.review[check.key];
    if (decision?.status === 'confirmed' && decision.value === check.value) {
      approvedKeys.push(check.key);
      continue;
    }
    blockers.push({
      key: check.key,
      labelHe: check.labelHe,
      kind: 'confirm',
      reasonHe: check.reasonHe,
      documentValue: check.value,
      systemValue: null,
      alternateValues: [],
      allowNotInContract: false,
    });
  }

  if (input.unitSelection?.required && !input.unitSelection.selectedUnitId) {
    blockers.push({
      key: 'match.unit_id',
      labelHe: 'יחידה במערכת',
      kind: 'missing',
      reasonHe: 'בחוזה לא מופיע מספר יחידה. בחרו יחידה קיימת מהנכס שנבחר.',
      documentValue: null,
      systemValue: input.unitSelection.selectedUnitLabel,
      alternateValues: [],
      allowNotInContract: false,
    });
  }

  for (const pending of input.existingLeasePending ?? []) {
    blockers.push({
      key: `existing:${pending.key}`,
      labelHe: pending.labelHe,
      kind: 'existing_lease',
      reasonHe: 'הערך בחוזה שונה מהחוזה הקיים במערכת — בחרו איזה ערך לשמור.',
      documentValue: null,
      systemValue: null,
      alternateValues: [],
      allowNotInContract: false,
    });
  }

  const missingRequired = blockers.filter((b) => b.kind === 'missing').length;
  const canContinue = blockers.length === 0;
  return {
    canContinue,
    blockers,
    recommended,
    approvedKeys,
    counts: {
      identified: input.rows.filter((r) => r.hasDocumentValue).length,
      needsDecision: blockers.length,
      missingRequired,
      approved: approvedKeys.length,
    },
    blockReasonHe: canContinue
      ? null
      : blockers.length === 1
        ? 'כדי להמשיך, יש להשלים עוד נתון נדרש אחד.'
        : `כדי להמשיך, יש להשלים עוד ${blockers.length} נתונים נדרשים.`,
  };
}
