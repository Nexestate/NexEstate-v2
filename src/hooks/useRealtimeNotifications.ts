import { useEffect } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isDemoMode } from '../lib/services/serviceHelpers';
import {
  DEFAULT_EXTENDED_NOTIFICATION_PREFS,
  legacyTypeEnabledInPrefs,
} from '../lib/notifications/preferences';
import { loadNotificationPrefs, shouldPushForNotificationType } from '../lib/notificationPrefs';
import { resolveSafeNotificationLink } from '../lib/notifications/deepLinks';
import { showBrowserNotification } from '../lib/pushNotifications';

/** Live push toasts when new rows land in notifications (e.g. new lead). */
export function useRealtimeNotifications(userId?: string) {
  useEffect(() => {
    if (!userId || isDemoMode() || !isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel(`notifications-push:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            type?: string;
            title?: string;
            message?: string;
            link?: string;
          };
          const prefs = loadNotificationPrefs();
          const extended = { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, ...prefs };
          const type = row.type ?? 'system';
          if (
            !shouldPushForNotificationType(type, prefs) ||
            !legacyTypeEnabledInPrefs(type, extended)
          ) {
            return;
          }

          let url =
            resolveSafeNotificationLink(row.link, '/broker/notifications') ??
            '/broker/notifications';
          // Support replies historically linked to /broker/settings without the support tab.
          if (type === 'support' && (url === '/broker/settings' || url === '/broker/settings/')) {
            url = '/broker/settings?tab=support';
          }

          showBrowserNotification({
            title: row.title ?? 'התראה חדשה',
            body: row.message ?? '',
            tag: row.id,
            url,
            type,
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [userId]);
}

/** Refetch in-app notification lists when rows change for the signed-in user. */
export function useNotificationsListRefresh(userId: string | undefined, onRefresh: () => void) {
  useEffect(() => {
    if (!userId || isDemoMode() || !isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel(`notifications-list:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          onRefresh();
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [userId, onRefresh]);
}
