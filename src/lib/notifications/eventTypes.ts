/** Platform notification event taxonomy (WP-D Wave 2). Single source for emitters and UI filters. */

export const NOTIFICATION_EVENT_SOURCE = {
  PUBLIC_INQUIRY: 'public_inquiry',
  COMMS_C1: 'comms_c1',
  COMMS_C2: 'comms_c2',
  LEASES: 'leases',
  FINANCE: 'finance',
  MAINTENANCE: 'maintenance',
  BACKUP: 'backup',
  PLATFORM: 'platform',
} as const;

export type NotificationEventSource =
  (typeof NOTIFICATION_EVENT_SOURCE)[keyof typeof NOTIFICATION_EVENT_SOURCE];

export const NOTIFICATION_EVENT_TYPE = {
  INQUIRY_CREATED: 'inquiry.created',
  EMAIL_DELIVERY_FAILED: 'email.delivery_failed',
  INBOUND_REPLY_RECEIVED: 'inbound_reply.received',
  LEASE_ENDING: 'lease.ending',
  PAYMENT_OVERDUE: 'payment.overdue',
  DEBT_ESCALATION: 'debt.escalation',
  FINANCE_INDEXATION_REVIEW: 'finance.indexation_review_due',
  FINANCE_LEASE_OPTION_EXPIRING: 'finance.lease_option_expiring',
  MAINTENANCE_REQUEST: 'maintenance.request',
  MAINTENANCE_PLANNED: 'maintenance.planned',
  SYSTEM_OUTAGE: 'system.outage_unexpected',
  BACKUP_FAILED: 'backup.failed',
  SYSTEM_FAULT: 'system.fault',
} as const;

export type NotificationEventType =
  (typeof NOTIFICATION_EVENT_TYPE)[keyof typeof NOTIFICATION_EVENT_TYPE];

/** Distinguishes planned/verified maintenance from unexpected outage (product copy + severity). */
export const NOTIFICATION_SEVERITY_KIND = {
  OPERATIONAL: 'operational',
  PLANNED_MAINTENANCE: 'planned_maintenance',
  UNEXPECTED_OUTAGE: 'unexpected_outage',
} as const;

export type NotificationSeverityKind =
  (typeof NOTIFICATION_SEVERITY_KIND)[keyof typeof NOTIFICATION_SEVERITY_KIND];

export const NOTIFICATION_ENTITY_TYPE = {
  INQUIRY: 'public_inquiry',
  SUPPORT_TICKET: 'support_ticket',
  LEASE: 'lease',
  PAYMENT: 'lease_payment',
  PROPERTY_UNIT: 'property_unit',
  BACKUP_JOB: 'backup_job',
  SYSTEM: 'system',
} as const;

export type NotificationEntityType =
  (typeof NOTIFICATION_ENTITY_TYPE)[keyof typeof NOTIFICATION_ENTITY_TYPE];

/** Maps event type → default in-app `notifications.type` column (backward compatible). */
export const EVENT_TO_LEGACY_NOTIFICATION_TYPE: Record<NotificationEventType, string> = {
  [NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED]: 'inquiry',
  [NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED]: 'alert',
  [NOTIFICATION_EVENT_TYPE.INBOUND_REPLY_RECEIVED]: 'support',
  [NOTIFICATION_EVENT_TYPE.LEASE_ENDING]: 'lease',
  [NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE]: 'alert',
  [NOTIFICATION_EVENT_TYPE.DEBT_ESCALATION]: 'alert',
  [NOTIFICATION_EVENT_TYPE.FINANCE_INDEXATION_REVIEW]: 'lease',
  [NOTIFICATION_EVENT_TYPE.FINANCE_LEASE_OPTION_EXPIRING]: 'lease',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_REQUEST]: 'alert',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED]: 'system',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE]: 'system',
  [NOTIFICATION_EVENT_TYPE.BACKUP_FAILED]: 'system',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_FAULT]: 'system',
};

export function defaultSeverityKindForEvent(
  eventType: NotificationEventType,
): NotificationSeverityKind {
  switch (eventType) {
    case NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED:
      return NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE;
    case NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE:
      return NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE;
    default:
      return NOTIFICATION_SEVERITY_KIND.OPERATIONAL;
  }
}