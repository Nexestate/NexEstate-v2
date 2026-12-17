import { describe, expect, it } from 'vitest';
import { NOTIFICATION_ENTITY_TYPE, NOTIFICATION_EVENT_TYPE } from '../notifications/eventTypes';
import { FINANCE_APPROVED_ACTION_KIND, approvedActionStubFromPayload } from './financeAutomationApprovedActions';
import type { FinanceAutomationEmitPayload } from './financeAutomationTypes';

describe('financeAutomationApprovedActions', () => {
  it('returns dry-run stub for supported automations', () => {
    const payload: FinanceAutomationEmitPayload = {
      automationId: 'debt_escalation_alerts',
      eventType: NOTIFICATION_EVENT_TYPE.DEBT_ESCALATION,
      entityType: NOTIFICATION_ENTITY_TYPE.PAYMENT,
      entityId: 'pay-1',
      title: 't',
      message: 'm',
      dedupeKey: 'k',
    };
    const stub = approvedActionStubFromPayload(payload);
    expect(stub?.dryRun).toBe(true);
    expect(stub?.kind).toBe(FINANCE_APPROVED_ACTION_KIND.PREPARE_DEBT_ESCALATION_REVIEW);
  });

  it('returns null for weekly digest', () => {
    const payload: FinanceAutomationEmitPayload = {
      automationId: 'weekly_finance_digest',
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE,
      entityType: NOTIFICATION_ENTITY_TYPE.PAYMENT,
      entityId: 'x',
      title: 't',
      message: 'm',
      dedupeKey: 'k',
    };
    expect(approvedActionStubFromPayload(payload)).toBeNull();
  });
});