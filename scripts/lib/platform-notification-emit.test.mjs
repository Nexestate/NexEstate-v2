import { emitPlatformNotificationHeld, toHeldEmitPlatformNotificationRpcArgs } from './platform-notification-emit.mjs';

let failed = 0;
const pass = (l) => console.log(`PASS ${l}`);
const fail = (l, d = '') => {
  console.log(`FAIL ${l}${d ? ` — ${d}` : ''}`);
  failed += 1;
};

const args = toHeldEmitPlatformNotificationRpcArgs({
  recipientUserId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  source: 'backup',
  eventType: 'backup.failed',
  title: 't',
  message: 'm',
  entityType: 'backup_job',
  entityId: 'job-1',
  dedupeKey: 'custom:dedupe',
  legacyType: 'system',
});

if (args.p_dedupe_key !== 'custom:dedupe') fail('dedupe override');
else pass('dedupe override');

if (args.p_legacy_type !== 'system') fail('legacy type');
else pass('legacy type');

const out = emitPlatformNotificationHeld(
  {
    recipientUserId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    source: 'leases',
    eventType: 'lease.ending',
    title: 'חוזה',
    message: 'מסתיים',
    agencyProfileId: 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',
    entityType: 'lease',
    entityId: 'cccccccc-dddd-4eee-8fff-000000000001',
    legacyType: 'lease',
  },
  { env: { PLATFORM_NOTIFICATION_EMIT_DRY_RUN: 'true' } },
);

if (!out.dry_run || out.rpc !== 'emit_platform_notification') fail('dry run emit');
else pass('dry run emit');

console.log(failed === 0 ? '\nALL PASS (platform-notification-emit)' : `\n${failed} FAIL`);
process.exit(failed ? 1 : 0);