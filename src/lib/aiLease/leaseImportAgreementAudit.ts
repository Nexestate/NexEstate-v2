import type { FieldReviewState } from './leaseImportReviewGate';
import { resolveLeaseContradictionsFromDocument } from './leaseClauseResolver';
import {
  runLeaseImportSelfAudit,
  type LeaseImportSelfAudit,
  type SelfAuditItem,
} from './leaseImportSelfAudit';

export const AUDIT_DECISION_PREFIX = 'audit.';

export type LeaseImportAgreementAudit = LeaseImportSelfAudit & {
  /** Honest capability label for UI. */
  engineLabelHe: string;
  unresolvedMaterialCount: number;
  hasBlockingMaterial: boolean;
};

function pushUnique(list: SelfAuditItem[], item: SelfAuditItem) {
  if (list.some((row) => row.id === item.id)) return;
  list.push(item);
}

function materialAcknowledged(review: FieldReviewState | undefined, auditId: string): boolean {
  const key = `${AUDIT_DECISION_PREFIX}${auditId}`;
  const d = review?.[key];
  return d?.status === 'confirmed';
}

/**
 * Full-document audit: deterministic rules + clause indexing/resolution.
 * Does not call external AI; semantic understanding is limited to indexed Hebrew patterns.
 */
export function runLeaseImportAgreementAudit(input: {
  fields: import('./types').AiLeaseExtractionFields;
  documentText?: string | null;
  fieldReview?: FieldReviewState;
  catalog?: Parameters<typeof runLeaseImportSelfAudit>[0]['catalog'];
}): LeaseImportAgreementAudit {
  const base = runLeaseImportSelfAudit({
    fields: input.fields,
    catalog: input.catalog,
  });
  const verified = [...base.verified];
  const review = [...base.review];
  let decisions = [...base.decisions];

  const resolutions = resolveLeaseContradictionsFromDocument({
    documentText: input.documentText,
    fields: input.fields,
  });

  for (const res of resolutions) {
    const decIdx = decisions.findIndex((d) => d.id === res.contradictionId || d.id === `rent_${res.contradictionId}`);
    const decisionId =
      decIdx >= 0
        ? decisions[decIdx]!.id
        : res.contradictionId.startsWith('rent_')
          ? res.contradictionId
          : res.contradictionId;

    if (res.resolved) {
      decisions = decisions.filter((d) => d.id !== decisionId && d.id !== `rent_${res.contradictionId}`);
      pushUnique(verified, {
        id: `resolved_${decisionId}`,
        tier: 'verified',
        titleHe: res.titleHe,
        bodyHe: `${res.explanationHe}${res.sourcePage ? ` (עמוד ${res.sourcePage})` : ''}`,
        sourcesHe: res.sourceSnippet ? [res.sourceSnippet] : undefined,
      });
    } else if (decIdx < 0 && res.evidence !== 'none') {
      pushUnique(review, {
        id: decisionId,
        tier: 'review',
        titleHe: res.titleHe,
        bodyHe: res.explanationHe,
        sourcesHe: res.sourceSnippet ? [res.sourceSnippet] : undefined,
      });
    }
  }

  const unresolvedMaterial = decisions.filter((d) => !materialAcknowledged(input.fieldReview, d.id));

  return {
    verified,
    review,
    decisions,
    engineLabelHe:
      'בדיקה אוטומטית: כללים מספריים + אינדקס סעיפים בעברית (לא מודל שפה חיצוני). סתירות שאין להן סעיף גובר במסמך דורשות החלטה.',
    unresolvedMaterialCount: unresolvedMaterial.length,
    hasBlockingMaterial: unresolvedMaterial.length > 0,
  };
}

export function auditDecisionReviewKey(auditItemId: string): string {
  return `${AUDIT_DECISION_PREFIX}${auditItemId}`;
}