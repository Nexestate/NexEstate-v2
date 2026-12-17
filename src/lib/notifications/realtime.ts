/** Supabase Realtime channel naming — must match RLS-filtered `user_id` on `notifications`. */

export function notificationsPushChannel(userId: string): string {
  return `notifications-push:${userId}`;
}

export function notificationsListChannel(userId: string): string {
  return `notifications-list:${userId}`;
}

export const NOTIFICATIONS_REALTIME_TABLE = 'notifications' as const;

export const NOTIFICATIONS_REALTIME_PUBLICATION_NOTE =
  'Ensure supabase_realtime includes public.notifications (existing broker/buyer hook). Wave 2 adds metadata columns only; same INSERT/* events.';