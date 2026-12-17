import type { AppNotification } from '../../types/domain';
import { NOTIFICATION_EVENT_TYPE, type NotificationEventType } from './eventTypes';

export type NotificationEventFamily =
  | 'comms'
  | 'finance'
  | 'leases'
  | 'maintenance'
  | 'platform'
  | 'other';

export const NOTIFICATION_EVENT_FAMILY_LABELS: Record<NotificationEventFamily, string> = {
  comms: 'תקשורת ופניות',
  finance: 'כספים וגבייה',
  leases: 'חוזים',
  maintenance: 'תחזוקה',
  platform: 'מערכת ופלטפורמה',
  other: 'אחר',
};

function familyForEventType(eventType: NotificationEventType | string): NotificationEventFamily {
  switch (eventType) {
    case NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED:
    case NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED:
    case NOTIFICATION_EVENT_TYPE.INBOUND_REPLY_RECEIVED:
      return 'comms';
    case NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE:
    case NOTIFICATION_EVENT_TYPE.DEBT_ESCALATION:
      return 'finance';
    case NOTIFICATION_EVENT_TYPE.LEASE_ENDING:
    case NOTIFICATION_EVENT_TYPE.FINANCE_INDEXATION_REVIEW:
    case NOTIFICATION_EVENT_TYPE.FINANCE_LEASE_OPTION_EXPIRING:
      return 'leases';
    case NOTIFICATION_EVENT_TYPE.MAINTENANCE_REQUEST:
    case NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED:
      return 'maintenance';
    case NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE:
    case NOTIFICATION_EVENT_TYPE.BACKUP_FAILED:
    case NOTIFICATION_EVENT_TYPE.SYSTEM_FAULT:
      return 'platform';
    default:
      return 'other';
  }
}

/** Classify a row for admin filters; works with legacy `type` when Wave 2 columns are absent. */
export function notificationEventFamily(notification: AppNotification): NotificationEventFamily {
  if (notification.event_type?.trim()) {
    return familyForEventType(notification.event_type.trim());
  }

  switch (notification.type) {
    case 'inquiry':
    case 'support':
    case 'lead':
      return 'comms';
    case 'payment':
    case 'alert':
      return 'finance';
    case 'lease':
      return 'leases';
    case 'system':
      return 'platform';
    default:
      return 'other';
  }
}