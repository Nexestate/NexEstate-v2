import type { NotificationEntityType, NotificationEventSource, NotificationEventType } from './eventTypes';

/** Stable idempotency key for server-side emitters (held SQL: unique per user_id + dedupe_key). */
export function buildNotificationDedupeKey(parts: {
  source: NotificationEventSource | string;
  eventType: NotificationEventType | string;
  entityType?: NotificationEntityType | string;
  entityId?: string;
  /** Optional scope for multi-tenant fan-out (e.g. agency profile). */
  scopeId?: string;
}): string {
  const segments = [parts.source.trim(), parts.eventType.trim()];
  if (parts.scopeId?.trim()) segments.push(`scope:${parts.scopeId.trim()}`);
  if (parts.entityType?.trim() && parts.entityId?.trim()) {
    segments.push(parts.entityType.trim(), parts.entityId.trim());
  }
  return segments.join(':');
}