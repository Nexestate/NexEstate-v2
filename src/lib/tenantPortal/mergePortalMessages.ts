import { readMessageLog } from '../tenantMessaging';
import {
  TENANT_PORTAL_DEMO_MESSAGES,
  type TenantPortalDemoMessage,
} from './demoPortalData';

/** Local log entries first, then demo fixtures — never mutates storage. */
export function buildTenantPortalInbox(): TenantPortalDemoMessage[] {
  const log = readMessageLog();
  const fromLog: TenantPortalDemoMessage[] = log.map((entry) => ({
    id: entry.id,
    subject: entry.subject,
    body: entry.body,
    sentAt: entry.sentAt,
    channel: 'in_app',
  }));
  const seen = new Set(fromLog.map((m) => m.id));
  const extras = TENANT_PORTAL_DEMO_MESSAGES.filter((m) => !seen.has(m.id));
  return [...fromLog, ...extras].sort(
    (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime(),
  );
}