import type { FinanceAutomationId } from './financeAutomationPrefs';
import type { FinanceAutomationEmitPayload } from './financeAutomationTypes';

export const FINANCE_APPROVED_ACTION_KIND = {
  PREPARE_LEASE_RENEWAL_TASK: 'finance.prepare_lease_renewal_task',
  PREPARE_PAYMENT_FOLLOWUP: 'finance.prepare_payment_followup',
  PREPARE_DEBT_ESCALATION_REVIEW: 'finance.prepare_debt_escalation_review',
  PREPARE_INDEXATION_REVIEW: 'finance.prepare_indexation_review',
  PREPARE_LEASE_OPTION_DECISION: 'finance.prepare_lease_option_decision',
} as const;

export type FinanceApprovedActionKind =
  (typeof FINANCE_APPROVED_ACTION_KIND)[keyof typeof FINANCE_APPROVED_ACTION_KIND];

export type FinanceApprovedActionStub = {
  kind: FinanceApprovedActionKind;
  automationId: FinanceAutomationId;
  entityType: FinanceAutomationEmitPayload['entityType'];
  entityId: string;
  dryRun: true;
  labelHe: string;
};

const ACTION_BY_AUTOMATION: Record<FinanceAutomationId, FinanceApprovedActionKind | null> = {
  lease_ending_alerts: FINANCE_APPROVED_ACTION_KIND.PREPARE_LEASE_RENEWAL_TASK,
  overdue_payment_alerts: FINANCE_APPROVED_ACTION_KIND.PREPARE_PAYMENT_FOLLOWUP,
  debt_escalation_alerts: FINANCE_APPROVED_ACTION_KIND.PREPARE_DEBT_ESCALATION_REVIEW,
  indexation_review_alerts: FINANCE_APPROVED_ACTION_KIND.PREPARE_INDEXATION_REVIEW,
  lease_option_expiry_alerts: FINANCE_APPROVED_ACTION_KIND.PREPARE_LEASE_OPTION_DECISION,
  weekly_finance_digest: null,
};

const LABEL_HE: Record<FinanceApprovedActionKind, string> = {
  [FINANCE_APPROVED_ACTION_KIND.PREPARE_LEASE_RENEWAL_TASK]: 'הכנת משימת חידוש (אישור בעלים נדרש)',
  [FINANCE_APPROVED_ACTION_KIND.PREPARE_PAYMENT_FOLLOWUP]: 'הכנת מעקב תשלום (ללא חיוב אוטומטי)',
  [FINANCE_APPROVED_ACTION_KIND.PREPARE_DEBT_ESCALATION_REVIEW]: 'בדיקת הסלמת חוב (ללא גבייה)',
  [FINANCE_APPROVED_ACTION_KIND.PREPARE_INDEXATION_REVIEW]: 'בדיקת הצמדה (ללא שינוי שיעור מע״מ)',
  [FINANCE_APPROVED_ACTION_KIND.PREPARE_LEASE_OPTION_DECISION]: 'החלטה על אופציה (ללא הפעלה אוטומטית)',
};

/** Notification-prep stubs only — no RPC, no ledger writes, no outbound email. */
export function approvedActionStubFromPayload(
  payload: FinanceAutomationEmitPayload,
): FinanceApprovedActionStub | null {
  const kind = ACTION_BY_AUTOMATION[payload.automationId];
  if (!kind) return null;
  return {
    kind,
    automationId: payload.automationId,
    entityType: payload.entityType,
    entityId: payload.entityId,
    dryRun: true,
    labelHe: LABEL_HE[kind],
  };
}