import type { UserRole } from '../../types';
import type { AppNotification } from '../../types/domain';
import { createNotification } from '../services/notificationsService';
import { adminDeepLinkForEntity } from './deepLinks';
import type { EmitPlatformNotificationPayload } from './emitPayload';
import { normalizeEmitPayload } from './emitPayload';
import {
  NOTIFICATION_ENTITY_TYPE,
  NOTIFICATION_EVENT_SOURCE,
  NOTIFICATION_EVENT_TYPE,
} from './eventTypes';
import { formatNotificationForViewer } from './messages';
import {
  loadExtendedNotificationPrefs,
  shouldDeliverInAppForEvent,
} from './preferences';
import { assertRecipientAllowedForEvent } from './permissions';

const CLIENT_EMIT_SESSION_PREFIX = 'nexestate-client-inapp-emit:';

function sessionDedupeConsumed(dedupeKey: string): boolean {
  try {
    const key = `${CLIENT_EMIT_SESSION_PREFIX}${dedupeKey}`;
    if (sessionStorage.getItem(key)) return true;
    sessionStorage.setItem(key, '1');
    return false;
  } catch {
    return false;
  }
}

function truncateSubject(subject: string, max = 80): string {
  const s = subject.trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

/**
 * Best-effort in-app insert via existing RLS (`createNotification`).
 * Does not send email/SMS. Production fan-out to all admins remains Edge/RPC (held SQL).
 */
export async function emitInAppPlatformNotification(
  payload: EmitPlatformNotificationPayload & { viewerRole?: UserRole },
): Promise<AppNotification | null> {
  const normalized = normalizeEmitPayload(payload);
  const prefs = loadExtendedNotificationPrefs();
  if (!shouldDeliverInAppForEvent(payload.eventType, prefs)) return null;

  const viewerRole = payload.viewerRole;
  if (
    !viewerRole ||
    !assertRecipientAllowedForEvent(payload.eventType, {
      recipientRole: viewerRole,
      recipientUserId: payload.recipientUserId,
      allowedUserIds: new Set([payload.recipientUserId]),
      agencyProfileId: payload.agencyProfileId,
    })
  ) {
    return null;
  }

  if (sessionDedupeConsumed(normalized.dedupeKey)) return null;

  const link =
    payload.link ??
    (payload.entityType && payload.entityId
      ? adminDeepLinkForEntity(payload.entityType, payload.entityId)
      : undefined);

  const display = formatNotificationForViewer(
    {
      title: payload.title,
      message: payload.message,
      technicalDetail: payload.technicalDetail,
      severityKind: payload.severityKind,
      eventType: payload.eventType,
    },
    payload.viewerRole,
  );

  return createNotification({
    userId: payload.recipientUserId,
    type: normalized.legacyType,
    title: display.title,
    message: display.message,
    severity: normalized.severity ?? 'info',
    link,
  });
}

export async function emitInquiryCreatedInApp(opts: {
  recipientUserId: string;
  viewerRole: UserRole | undefined;
  inquiryId: string;
  subject: string;
}): Promise<AppNotification | null> {
  const subject = truncateSubject(opts.subject || 'פנייה מהאתר');
  return emitInAppPlatformNotification({
    recipientUserId: opts.recipientUserId,
    viewerRole: opts.viewerRole,
    source: NOTIFICATION_EVENT_SOURCE.PUBLIC_INQUIRY,
    eventType: NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED,
    entityType: NOTIFICATION_ENTITY_TYPE.INQUIRY,
    entityId: opts.inquiryId,
    title: 'פנייה חדשה מהאתר',
    message: `התקבלה פנייה ציבורית: «${subject}».`,
    severity: 'info',
    link: adminDeepLinkForEntity(NOTIFICATION_ENTITY_TYPE.INQUIRY, opts.inquiryId),
  });
}

export async function emitInquiryEmailDeliveryFailedInApp(opts: {
  recipientUserId: string;
  viewerRole: UserRole | undefined;
  inquiryId: string;
  subject: string;
  visitorStatus?: string | null;
  adminStatus?: string | null;
  providerHint?: string | null;
}): Promise<AppNotification | null> {
  const subject = truncateSubject(opts.subject || 'פנייה');
  const technicalDetail = [
    opts.visitorStatus ? `visitor=${opts.visitorStatus}` : null,
    opts.adminStatus ? `admin=${opts.adminStatus}` : null,
    opts.providerHint?.trim() ? opts.providerHint.trim() : null,
  ]
    .filter(Boolean)
    .join('; ');

  return emitInAppPlatformNotification({
    recipientUserId: opts.recipientUserId,
    viewerRole: opts.viewerRole,
    source: NOTIFICATION_EVENT_SOURCE.PUBLIC_INQUIRY,
    eventType: NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED,
    entityType: NOTIFICATION_ENTITY_TYPE.INQUIRY,
    entityId: opts.inquiryId,
    title: 'כשל במשלוח מייל לפנייה',
    message: `לא ניתן להשלים משלוח מייל עבור «${subject}». בדקו את הפנייה במרכז התמיכה.`,
    severity: 'warning',
    technicalDetail: technicalDetail || undefined,
    link: adminDeepLinkForEntity(NOTIFICATION_ENTITY_TYPE.INQUIRY, opts.inquiryId),
  });
}

export async function emitLeaseEndingInApp(opts: {
  recipientUserId: string;
  viewerRole: UserRole | undefined;
  leaseId: string;
  propertyLabel: string;
  daysUntilEnd: number;
  agencyProfileId: string;
}): Promise<AppNotification | null> {
  const label = opts.propertyLabel.trim() || 'נכס';
  const days =
    opts.daysUntilEnd <= 0
      ? 'הסתיים או עומד להסתיים'
      : `בעוד ${opts.daysUntilEnd} ימים`;
  return emitInAppPlatformNotification({
    recipientUserId: opts.recipientUserId,
    viewerRole: opts.viewerRole,
    agencyProfileId: opts.agencyProfileId,
    source: NOTIFICATION_EVENT_SOURCE.LEASES,
    eventType: NOTIFICATION_EVENT_TYPE.LEASE_ENDING,
    entityType: NOTIFICATION_ENTITY_TYPE.LEASE,
    entityId: opts.leaseId,
    title: 'חוזה שכירות מסתיים בקרוב',
    message: `חוזה ב«${label}» ${days}. בדקו חידוש או סיום.`,
    severity: opts.daysUntilEnd <= 14 ? 'warning' : 'info',
    link: adminDeepLinkForEntity(NOTIFICATION_ENTITY_TYPE.LEASE, opts.leaseId),
  });
}