import {
  DEFAULT_EXTENDED_NOTIFICATION_PREFS,
  loadExtendedNotificationPrefs,
  saveExtendedNotificationPrefs,
  type ExtendedNotificationPrefs,
} from '../notifications/preferences';
import { isDemoMode, requireSupabase } from './serviceHelpers';

type PrefsRow = {
  platform_alerts: boolean;
  inquiry_alerts: boolean;
  support_alerts: boolean;
  lease_alerts: boolean;
  payment_alerts: boolean;
  maintenance_alerts: boolean;
  system_alerts: boolean;
  push_enabled: boolean;
};

function fromRow(row: PrefsRow, local: ExtendedNotificationPrefs): ExtendedNotificationPrefs {
  return {
    ...local,
    platformAlerts: row.platform_alerts,
    inquiryAlerts: row.inquiry_alerts,
    supportAlerts: row.support_alerts,
    leaseAlerts: row.lease_alerts,
    paymentAlerts: row.payment_alerts,
    maintenanceAlerts: row.maintenance_alerts,
    systemAlerts: row.system_alerts,
    pushEnabled: row.push_enabled,
  };
}

export async function loadNotificationPreferencesForUser(
  userId: string | null | undefined,
): Promise<ExtendedNotificationPrefs> {
  const local = loadExtendedNotificationPrefs();
  if (isDemoMode() || !userId) return local;
  const client = requireSupabase();
  const { data, error } = await client
    .from('notification_preferences')
    .select(
      'platform_alerts, inquiry_alerts, support_alerts, lease_alerts, payment_alerts, maintenance_alerts, system_alerts, push_enabled',
    )
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, ...local };
  return fromRow(data as PrefsRow, local);
}

export async function saveNotificationPreferencesForUser(
  userId: string | null | undefined,
  prefs: ExtendedNotificationPrefs,
): Promise<void> {
  saveExtendedNotificationPrefs(prefs);
  if (isDemoMode() || !userId) return;
  const client = requireSupabase();
  const { error } = await client.from('notification_preferences').upsert(
    {
      user_id: userId,
      platform_alerts: prefs.platformAlerts,
      inquiry_alerts: prefs.inquiryAlerts,
      support_alerts: prefs.supportAlerts,
      lease_alerts: prefs.leaseAlerts,
      payment_alerts: prefs.paymentAlerts,
      maintenance_alerts: prefs.maintenanceAlerts,
      system_alerts: prefs.systemAlerts,
      push_enabled: prefs.pushEnabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw new Error(error.message);
}
