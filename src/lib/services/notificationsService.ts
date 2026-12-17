import { DEMO_NOTIFICATIONS } from '../../data/demoData';
import { buildNotificationDedupeKey } from '../notifications/dedupe';
import type {
  AppNotification,
  NotificationSeverity,
  NotificationSeverityKind,
} from '../../types/domain';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export type CreateNotificationPayload = {
  userId: string;
  type: string;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  link?: string;
};

const NOTIFICATIONS_SELECT_BASE =
  'id,type,title,message,severity,is_read,link,created_at';
const NOTIFICATIONS_SELECT_WAVE2 = `${NOTIFICATIONS_SELECT_BASE},event_type,severity_kind,technical_detail`;

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  message: string | null;
  severity: AppNotification['severity'];
  is_read: boolean;
  link?: string | null;
  created_at: string;
  event_type?: string | null;
  severity_kind?: string | null;
  technical_detail?: string | null;
};

function mapNotificationRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message ?? '',
    severity: row.severity,
    is_read: row.is_read,
    link: row.link ?? undefined,
    created_at: row.created_at,
    event_type: row.event_type ?? undefined,
    severity_kind: (row.severity_kind as NotificationSeverityKind | null | undefined) ?? undefined,
    technical_detail: row.technical_detail ?? undefined,
  };
}

function isMissingColumnError(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return m.includes('column') && (m.includes('does not exist') || m.includes('could not find'));
}

export async function fetchNotifications(userId?: string): Promise<AppNotification[]> {
  if (isDemoMode()) return DEMO_NOTIFICATIONS;

  const client = requireSupabase();
  const run = async (select: string) => {
    let query = client.from('notifications').select(select).order('created_at', { ascending: false });
    if (userId) query = query.eq('user_id', userId);
    return query;
  };

  let { data, error } = await run(NOTIFICATIONS_SELECT_WAVE2);
  if (error && isMissingColumnError(error.message)) {
    ({ data, error } = await run(NOTIFICATIONS_SELECT_BASE));
  }
  throwIfError(error);

  return (data ?? []).map((row) => mapNotificationRow(row as unknown as NotificationRow));
}

/** Stable idempotency key for server-side notification emitters (e.g. inquiry, delivery_failed). */
export function emitNotificationDedupeKey(parts: {
  source: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  scopeId?: string;
}): string {
  return buildNotificationDedupeKey(parts);
}

/** First occurrence wins; list is assumed newest-first from fetch. */
export function uniqueNotificationsById(notifications: AppNotification[]): AppNotification[] {
  const seen = new Set<string>();
  return notifications.filter((n) => {
    if (seen.has(n.id)) return false;
    seen.add(n.id);
    return true;
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  if (isDemoMode()) {
    const n = DEMO_NOTIFICATIONS.find((x) => x.id === id);
    if (n) n.is_read = true;
    return;
  }

  const client = requireSupabase();
  const { error } = await client.from('notifications').update({ is_read: true }).eq('id', id);
  throwIfError(error);
}

export async function markAllNotificationsRead(userId?: string): Promise<void> {
  if (isDemoMode()) {
    DEMO_NOTIFICATIONS.forEach((n) => {
      n.is_read = true;
    });
    return;
  }

  const client = requireSupabase();
  let query = client.from('notifications').update({ is_read: true });
  if (userId) query = query.eq('user_id', userId);
  const { error } = await query;
  throwIfError(error);
}

export function getUnreadCount(notifications: AppNotification[]): number {
  return notifications.filter((n) => !n.is_read).length;
}

export async function createNotification(payload: CreateNotificationPayload): Promise<AppNotification | null> {
  if (isDemoMode()) {
    const notification: AppNotification = {
      id: `notif-${Date.now()}`,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      severity: payload.severity ?? 'info',
      is_read: false,
      created_at: new Date().toISOString(),
    };
    DEMO_NOTIFICATIONS.unshift(notification);
    return notification;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('notifications')
    .insert({
      user_id: payload.userId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      severity: payload.severity ?? 'info',
      link: payload.link,
      is_read: false,
    })
    .select('*')
    .single();

  throwIfError(error);
  if (!data) return null;

  return {
    id: data.id,
    type: data.type,
    title: data.title,
    message: data.message ?? '',
    severity: data.severity,
    is_read: data.is_read,
    link: data.link ?? undefined,
    created_at: data.created_at,
  };
}
