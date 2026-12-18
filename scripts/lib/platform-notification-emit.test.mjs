import { describe, expect, it } from 'vitest';
import { emitPlatformNotificationHeld, toHeldEmitPlatformNotificationRpcArgs } from './platform-notification-emit.mjs';

describe('platform-notification-emit', () => {
  it('keeps a custom dedupe key and legacy type', () => {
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
    expect(args.p_dedupe_key).toBe('custom:dedupe');
    expect(args.p_legacy_type).toBe('system');
  });

  it('emits a dry-run payload without calling production', () => {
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
    expect(out.dry_run).toBe(true);
    expect(out.rpc).toBe('emit_platform_notification');
  });
});
