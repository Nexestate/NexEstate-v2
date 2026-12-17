#!/usr/bin/env node
/**
 * Finance automation — lease ending scan stub (local/synthetic only).
 * Emits held `emit_platform_notification` payloads via shared dry-run helper; no DB, no cron deploy.
 *
 * Usage:
 *   node scripts/finance/lease-ending-scan-stub.mjs
 *
 * Env:
 *   PLATFORM_NOTIFICATION_EMIT_DRY_RUN — default true
 *   FINANCE_LEASE_ENDING_STUB_FIXTURE — optional path to JSON array of lease rows
 */
import { readFileSync } from 'node:fs';
import { emitPlatformNotificationHeld } from '../lib/platform-notification-emit.mjs';

const DEFAULT_FIXTURE = [
  {
    leaseId: 'aaaaaaaa-bbbb-4ccc-8ddd-111111111111',
    recipientUserId: 'bbbbbbbb-cccc-4ddd-8eee-222222222222',
    agencyProfileId: 'cccccccc-dddd-4eee-8fff-333333333333',
    propertyLabel: 'דירה 12, רחוב הרצל 5',
    endDate: daysFromNow(21),
  },
  {
    leaseId: 'aaaaaaaa-bbbb-4ccc-8ddd-444444444444',
    recipientUserId: 'bbbbbbbb-cccc-4ddd-8eee-222222222222',
    agencyProfileId: 'cccccccc-dddd-4eee-8fff-333333333333',
    propertyLabel: 'משרד A, מגדל יפו',
    endDate: daysFromNow(7),
  },
];

function daysFromNow(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysUntil(endDateIso, today = new Date()) {
  const end = new Date(`${endDateIso}T00:00:00Z`);
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  return Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
}

function loadFixture() {
  const path = process.env.FINANCE_LEASE_ENDING_STUB_FIXTURE?.trim();
  if (!path) return DEFAULT_FIXTURE;
  return JSON.parse(readFileSync(path, 'utf8'));
}

function buildLeaseEndingPayload(row) {
  const days = daysUntil(row.endDate);
  const label = row.propertyLabel || 'נכס';
  const windowDays = 90;
  if (days > windowDays) return null;

  const dedupeKey = `leases:lease.ending:scope:${row.agencyProfileId}:lease:${row.leaseId}:${row.endDate}`;
  const message =
    days <= 0
      ? `חוזה ב«${label}» הסתיים או עומד להסתיים. בדקו חידוש או סיום.`
      : `חוזה ב«${label}» מסתיים בעוד ${days} ימים. בדקו חידוש או סיום.`;

  return {
    recipientUserId: row.recipientUserId,
    agencyProfileId: row.agencyProfileId,
    source: 'leases',
    eventType: 'lease.ending',
    entityType: 'lease',
    entityId: row.leaseId,
    dedupeKey,
    title: 'חוזה שכירות מסתיים בקרוב',
    message,
    severity: days <= 14 ? 'warning' : 'info',
    severityKind: 'operational',
    legacyType: 'lease',
    link: `/broker/properties?lease=${row.leaseId}`,
    technicalDetail: `end_date=${row.endDate}; days_until=${days}; stub_scan=true`,
  };
}

function main() {
  const rows = loadFixture();
  let emitted = 0;
  for (const row of rows) {
    const payload = buildLeaseEndingPayload(row);
    if (!payload) continue;
    emitPlatformNotificationHeld(payload, { logTag: 'finance_lease_ending_scan_stub' });
    emitted += 1;
  }
  console.log(`lease-ending-scan-stub: ${emitted} dry-run emit(s) from ${rows.length} row(s)`);
}

main();