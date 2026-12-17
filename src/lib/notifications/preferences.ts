import type { NotificationEventType } from './eventTypes';
import { NOTIFICATION_EVENT_TYPE } from './eventTypes';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
} from '../notificationPrefs';

export type InAppPreferenceKey =
  | 'platformAlerts'
  | 'inquiryAlerts'
  | 'supportAlerts'
  | 'leaseAlerts'
  | 'paymentAlerts'
  | 'maintenanceAlerts'
  | 'systemAlerts';

/** Maps Wave 2 events to broker/admin preference toggles (extends localStorage prefs until DB table ships). */
export const EVENT_IN_APP_PREFERENCE: Record<NotificationEventType, InAppPreferenceKey> = {
  [NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED]: 'inquiryAlerts',
  [NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED]: 'platformAlerts',
  [NOTIFICATION_EVENT_TYPE.INBOUND_REPLY_RECEIVED]: 'supportAlerts',
  [NOTIFICATION_EVENT_TYPE.LEASE_ENDING]: 'leaseAlerts',
  [NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE]: 'paymentAlerts',
  [NOTIFICATION_EVENT_TYPE.DEBT_ESCALATION]: 'paymentAlerts',
  [NOTIFICATION_EVENT_TYPE.FINANCE_INDEXATION_REVIEW]: 'leaseAlerts',
  [NOTIFICATION_EVENT_TYPE.FINANCE_LEASE_OPTION_EXPIRING]: 'leaseAlerts',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_REQUEST]: 'maintenanceAlerts',
  [NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED]: 'systemAlerts',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE]: 'systemAlerts',
  [NOTIFICATION_EVENT_TYPE.BACKUP_FAILED]: 'systemAlerts',
  [NOTIFICATION_EVENT_TYPE.SYSTEM_FAULT]: 'systemAlerts',
};

export type ExtendedNotificationPrefs = NotificationPrefs & {
  platformAlerts: boolean;
  inquiryAlerts: boolean;
  supportAlerts: boolean;
  leaseAlerts: boolean;
  paymentAlerts: boolean;
  maintenanceAlerts: boolean;
  systemAlerts: boolean;
};

export const DEFAULT_EXTENDED_NOTIFICATION_PREFS: ExtendedNotificationPrefs = {
  emailAlerts: true,
  leadAlerts: true,
  leaseExpiry: true,
  leaseDays: 7,
  weeklyDigest: false,
  pushEnabled: false,
  platformAlerts: true,
  inquiryAlerts: true,
  supportAlerts: true,
  leaseAlerts: true,
  paymentAlerts: true,
  maintenanceAlerts: true,
  systemAlerts: true,
};

export function preferenceKeyForEvent(eventType: NotificationEventType): InAppPreferenceKey {
  return EVENT_IN_APP_PREFERENCE[eventType];
}

export function shouldDeliverInAppForEvent(
  eventType: NotificationEventType,
  prefs: ExtendedNotificationPrefs,
): boolean {
  const key = preferenceKeyForEvent(eventType);
  return prefs[key] !== false;
}

/** Align legacy push hook (`shouldPushForNotificationType`) with event families. */
export function legacyTypeEnabledInPrefs(
  legacyType: string,
  prefs: ExtendedNotificationPrefs,
): boolean {
  if (legacyType === 'lead' || legacyType === 'inquiry') return prefs.inquiryAlerts && prefs.leadAlerts;
  if (legacyType === 'lease') return prefs.leaseAlerts && prefs.leaseExpiry;
  if (legacyType === 'support') return prefs.supportAlerts;
  if (legacyType === 'alert') return prefs.paymentAlerts || prefs.platformAlerts;
  if (legacyType === 'system') return prefs.systemAlerts;
  return true;
}

const EXTENDED_PREFS_STORAGE_KEY = 'nexestate-notification-extended-v1';

export function loadExtendedNotificationPrefs(): ExtendedNotificationPrefs {
  const base = loadNotificationPrefs();
  try {
    const raw = localStorage.getItem(EXTENDED_PREFS_STORAGE_KEY);
    const extended = raw ? (JSON.parse(raw) as Partial<ExtendedNotificationPrefs>) : {};
    return { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, ...base, ...extended };
  } catch {
    return { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, ...base };
  }
}

export function saveExtendedNotificationPrefs(prefs: ExtendedNotificationPrefs): void {
  saveNotificationPrefs(prefs);
  const {
    platformAlerts,
    inquiryAlerts,
    supportAlerts,
    leaseAlerts,
    paymentAlerts,
    maintenanceAlerts,
    systemAlerts,
  } = prefs;
  localStorage.setItem(
    EXTENDED_PREFS_STORAGE_KEY,
    JSON.stringify({
      platformAlerts,
      inquiryAlerts,
      supportAlerts,
      leaseAlerts,
      paymentAlerts,
      maintenanceAlerts,
      systemAlerts,
    }),
  );
}