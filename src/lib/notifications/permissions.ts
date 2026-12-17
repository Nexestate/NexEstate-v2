import type { UserRole } from '../../types';
import type { NotificationEventType } from './eventTypes';
import { NOTIFICATION_EVENT_TYPE } from './eventTypes';

export type NotificationAudience =
  | 'platform_admin'
  | 'broker_agency'
  | 'property_stakeholder'
  | 'end_user';

/** Who may receive each event class (design SOT — enforced server-side in held RLS + emit RPC). */
export const EVENT_AUDIENCE: Record<NotificationEventType, NotificationAudience> = {
  [NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.INBOUND_REPLY_RECEIVED]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.LEASE_ENDING]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.DEBT_ESCALATION]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.FINANCE_INDEXATION_REVIEW]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.FINANCE_LEASE_OPTION_EXPIRING]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_REQUEST]: 'broker_agency',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.BACKUP_FAILED]: 'platform_admin',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_FAULT]: 'platform_admin',
};

export function isPlatformAdminRole(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'superadmin';
}

/**
 * Tenant isolation: agency-scoped events must only target users in `allowedUserIds`
 * resolved server-side from agency membership / property shares — never client-provided lists alone.
 */
export function assertRecipientAllowedForEvent(
  eventType: NotificationEventType,
  opts: {
    recipientRole: UserRole;
    recipientUserId: string;
    allowedUserIds: ReadonlySet<string>;
    agencyProfileId?: string | null;
  },
): boolean {
  if (!opts.allowedUserIds.has(opts.recipientUserId)) return false;

  const audience = EVENT_AUDIENCE[eventType];
  if (audience === 'platform_admin') {
    return isPlatformAdminRole(opts.recipientRole);
  }
  if (audience === 'broker_agency') {
    if (!opts.agencyProfileId) return false;
    return ['broker', 'owner', 'manager', 'partner', 'admin', 'superadmin'].includes(
      opts.recipientRole,
    );
  }
  return true;
}