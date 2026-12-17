import type { UserRole } from '../../types';
import type { AppNotification, Lease, Payment } from '../../types/domain';
import {
  daysUntilDate,
  leasesEndingWithin,
  overduePayments,
} from '../brokerDashboardInsights';
import { loadExtendedNotificationPrefs, shouldDeliverInAppForEvent } from '../notifications/preferences';
import {
  NOTIFICATION_ENTITY_TYPE,
  NOTIFICATION_EVENT_SOURCE,
  NOTIFICATION_EVENT_TYPE,
  type NotificationEventType,
} from '../notifications/eventTypes';
import { adminDeepLinkForEntity } from '../notifications/deepLinks';
import { normalizeEmitPayload } from '../notifications/emitPayload';
import { createNotification } from '../services/notificationsService';
import { fetchLeases } from '../services/leasesService';
import { fetchPayments } from '../services/paymentsService';
import { loadFinanceAutomationPrefs } from '../services/financeAutomationPrefsService';
import type { FinanceAutomationId, FinanceAutomationPrefs } from './financeAutomationPrefs';

export type FinanceAutomationScanOptions = {
  recipientUserId: string;
  viewerRole?: UserRole;
  managerId?: string;
  /** When true (default), only returns payloads — no `createNotification` inserts. */
  dryRun?: boolean;
  leaseEndingWithinDays?: number;
};

export type FinanceAutomationEmitPayload = {
  eventType: NotificationEventType;
  automationId: FinanceAutomationId;
  title: string;
  message: string;
  entityType: typeof NOTIFICATION_ENTITY_TYPE.LEASE | typeof NOTIFICATION_ENTITY_TYPE.PAYMENT;
  entityId: string;
  link?: string;
  dedupeKey: string;
};

export type FinanceAutomationScanResult = {
  dryRun: boolean;
  payloads: FinanceAutomationEmitPayload[];
  delivered: AppNotification[];
  skipped: { reason: string; count: number }[];
};

const FINANCE_EMIT_SESSION_PREFIX = 'nexestate-finance-auto-emit:';

function sessionDedupeConsumed(dedupeKey: string): boolean {
  try {
    const key = `${FINANCE_EMIT_SESSION_PREFIX}${dedupeKey}`;
    if (sessionStorage.getItem(key)) return true;
    sessionStorage.setItem(key, '1');
    return false;
  } catch {
    return false;
  }
}

function automationEnabled(prefs: FinanceAutomationPrefs, id: FinanceAutomationId): boolean {
  return prefs[id] === true;
}

function brokerLinkForEntity(
  entityType: FinanceAutomationEmitPayload['entityType'],
  entityId: string,
): string | undefined {
  if (entityType === NOTIFICATION_ENTITY_TYPE.LEASE) {
    return `/broker/leases?highlight=${encodeURIComponent(entityId)}`;
  }
  return adminDeepLinkForEntity(entityType, entityId);
}

async function deliverPayload(
  opts: FinanceAutomationScanOptions,
  prefs: FinanceAutomationPrefs,
  payload: FinanceAutomationEmitPayload,
): Promise<AppNotification | null> {
  if (!automationEnabled(prefs, payload.automationId)) return null;

  const inAppPrefs = loadExtendedNotificationPrefs();
  if (!shouldDeliverInAppForEvent(payload.eventType, inAppPrefs)) return null;

  if (opts.dryRun !== false) return null;

  if (sessionDedupeConsumed(payload.dedupeKey)) return null;

  const normalized = normalizeEmitPayload({
    recipientUserId: opts.recipientUserId,
    source: NOTIFICATION_EVENT_SOURCE.FINANCE,
    eventType: payload.eventType,
    title: payload.title,
    message: payload.message,
    entityType: payload.entityType,
    entityId: payload.entityId,
    link: payload.link,
    dedupeKey: payload.dedupeKey,
    severity: payload.eventType === NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE ? 'warning' : 'info',
  });

  return createNotification({
    userId: opts.recipientUserId,
    type: normalized.legacyType,
    title: payload.title,
    message: payload.message,
    severity: normalized.severity ?? 'info',
    link: payload.link,
  });
}

function buildLeaseEndingPayloads(
  leases: Lease[],
  withinDays: number,
): FinanceAutomationEmitPayload[] {
  const ending = leasesEndingWithin(leases, withinDays);
  return ending.map((lease) => {
    const days = daysUntilDate(lease.end_date);
    const label = lease.tenant_name || 'שוכר';
    const property = lease.property_title ?? 'נכס';
    return {
      automationId: 'lease_ending_alerts',
      eventType: NOTIFICATION_EVENT_TYPE.LEASE_ENDING,
      entityType: NOTIFICATION_ENTITY_TYPE.LEASE,
      entityId: lease.id,
      title: 'חוזה עומד להסתיים',
      message: `${label} · ${property} — ${days} ימים לסיום (${lease.end_date}).`,
      link: brokerLinkForEntity(NOTIFICATION_ENTITY_TYPE.LEASE, lease.id),
      dedupeKey: normalizeEmitPayload({
        recipientUserId: 'scan',
        source: NOTIFICATION_EVENT_SOURCE.FINANCE,
        eventType: NOTIFICATION_EVENT_TYPE.LEASE_ENDING,
        entityType: NOTIFICATION_ENTITY_TYPE.LEASE,
        entityId: lease.id,
        title: 'חוזה עומד להסתיים',
        message: `${label} · ${property}`,
      }).dedupeKey,
    };
  });
}

function buildOverduePaymentPayloads(payments: Payment[]): FinanceAutomationEmitPayload[] {
  return overduePayments(payments).map((payment) => ({
    automationId: 'overdue_payment_alerts' as const,
    eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE,
    entityType: NOTIFICATION_ENTITY_TYPE.PAYMENT,
    entityId: payment.id,
    title: 'תשלום שכירות באיחור',
    message: `${payment.tenant_name || 'שוכר'} · ${payment.property_title ?? 'נכס'} — ${payment.amount} ₪ (מועד ${payment.due_date}).`,
    link: brokerLinkForEntity(NOTIFICATION_ENTITY_TYPE.PAYMENT, payment.id),
    dedupeKey: normalizeEmitPayload({
      recipientUserId: 'scan',
      source: NOTIFICATION_EVENT_SOURCE.FINANCE,
      eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_OVERDUE,
      entityType: NOTIFICATION_ENTITY_TYPE.PAYMENT,
      entityId: payment.id,
      title: 'תשלום שכירות באיחור',
      message: `${payment.tenant_name || 'שוכר'} · ${payment.property_title ?? 'נכס'}`,
    }).dedupeKey,
  }));
}

/**
 * Read-only scan over leases / lease_payments. No charge generation, webhooks, or ledger RPCs.
 * `dryRun` defaults to true — set false only in controlled client/dev runs.
 */
export async function runFinanceAutomationsScan(
  options: FinanceAutomationScanOptions,
): Promise<FinanceAutomationScanResult> {
  const dryRun = options.dryRun !== false;
  const prefs = await loadFinanceAutomationPrefs(options.recipientUserId);
  const inAppPrefs = loadExtendedNotificationPrefs();
  const withinDays =
    options.leaseEndingWithinDays ??
    (typeof inAppPrefs.leaseDays === 'number' && inAppPrefs.leaseDays > 0 ? inAppPrefs.leaseDays : 30);

  const [leases, payments] = await Promise.all([
    fetchLeases(options.managerId),
    fetchPayments(),
  ]);

  const payloads: FinanceAutomationEmitPayload[] = [];

  if (automationEnabled(prefs, 'lease_ending_alerts')) {
    payloads.push(...buildLeaseEndingPayloads(leases, withinDays));
  }

  if (automationEnabled(prefs, 'overdue_payment_alerts')) {
    payloads.push(...buildOverduePaymentPayloads(payments));
  }

  const delivered: AppNotification[] = [];
  const skipped: { reason: string; count: number }[] = [];

  if (automationEnabled(prefs, 'weekly_finance_digest')) {
    skipped.push({ reason: 'weekly_finance_digest_not_implemented', count: 1 });
  }

  for (const payload of payloads) {
    const notification = await deliverPayload({ ...options, dryRun }, prefs, payload);
    if (notification) delivered.push(notification);
  }

  return { dryRun, payloads, delivered, skipped };
}