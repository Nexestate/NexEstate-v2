import type { NotificationSeverity } from '../../types/domain';
import type {
  NotificationEntityType,
  NotificationEventSource,
  NotificationEventType,
  NotificationSeverityKind,
} from './eventTypes';
import { EVENT_TO_LEGACY_NOTIFICATION_TYPE } from './eventTypes';
import { buildNotificationDedupeKey } from './dedupe';

/** Shape consumed by held SQL `emit_platform_notification` (server-only). */
export type EmitPlatformNotificationPayload = {
  recipientUserId: string;
  source: NotificationEventSource;
  eventType: NotificationEventType;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  severityKind?: NotificationSeverityKind;
  entityType?: NotificationEntityType;
  entityId?: string;
  link?: string;
  technicalDetail?: string;
  agencyProfileId?: string;
  dedupeKey?: string;
};

export function normalizeEmitPayload(
  payload: EmitPlatformNotificationPayload,
): EmitPlatformNotificationPayload & {
  dedupeKey: string;
  legacyType: string;
} {
  const dedupeKey =
    payload.dedupeKey ??
    buildNotificationDedupeKey({
      source: payload.source,
      eventType: payload.eventType,
      entityType: payload.entityType,
      entityId: payload.entityId,
      scopeId: payload.agencyProfileId,
    });

  return {
    ...payload,
    dedupeKey,
    legacyType: EVENT_TO_LEGACY_NOTIFICATION_TYPE[payload.eventType],
    severity: payload.severity ?? 'info',
  };
}

export type NotificationEmitAuditRow = {
  id: string;
  dedupeKey: string;
  eventType: string;
  recipientUserId: string;
  outcome: 'inserted' | 'deduped' | 'rejected';
  reason?: string;
  createdAt: string;
};