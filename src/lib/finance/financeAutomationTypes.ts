import type { NotificationEventType } from '../notifications/eventTypes';
import { NOTIFICATION_ENTITY_TYPE } from '../notifications/eventTypes';
import type { FinanceAutomationId } from './financeAutomationPrefs';

export type FinanceAutomationEmitPayload = {
  eventType: NotificationEventType;
  automationId: FinanceAutomationId;
  title: string;
  message: string;
  entityType: typeof NOTIFICATION_ENTITY_TYPE.LEASE | typeof NOTIFICATION_ENTITY_TYPE.PAYMENT;
  entityId: string;
  link?: string;
  dedupeKey: string;
};