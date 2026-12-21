import type { WorkbenchFieldRow } from './leaseImportWorkbenchModel';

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
    return { ...base, kind: 'missing', reasonHe: 'נתון נדרש שלא נמצא במסמך.' };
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
  existingLeasePending?: Array<{ key: string; labelHe: string }>;
}): ReviewGate {
  const blockers: ReviewBlocker[] = [];
  const recommended: WorkbenchFieldRow[] = [];
  const approvedKeys: string[] = [];

  for (const row of input.rows) {
    const decision = input.review[row.key];
    if (decisionIsValid(decision, row)) {
      approvedKeys.push(row.key);
      continue;
    }
    const blocker = blockerFor(row);
    if (blocker) {
      blockers.push(blocker);
    } else if (!row.critical && row.hasDocumentValue && (row.needsReview || row.source === 'inferred')) {
      recommended.push(row);
    }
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
