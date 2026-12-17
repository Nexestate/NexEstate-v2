import { describe, expect, it } from 'vitest';
import {
  planEdgeEmitPlatformNotification,
  toEmitPlatformNotificationRpcParams,
} from './emitServer';
import {
  NOTIFICATION_ENTITY_TYPE,
  NOTIFICATION_EVENT_SOURCE,
  NOTIFICATION_EVENT_TYPE,
} from './eventTypes';

const LEASE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const USER_ID = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';

describe('toEmitPlatformNotificationRpcParams', () => {
  it('maps payload fields to held RPC kwargs', () => {
    const params = toEmitPlatformNotificationRpcParams({
      recipientUserId: USER_ID,
      source: NOTIFICATION_EVENT_SOURCE.BACKUP,
      eventType: NOTIFICATION_EVENT_TYPE.BACKUP_FAILED,
      title: 'כשל גיבוי',
      message: 'פרטים',
      entityType: NOTIFICATION_ENTITY_TYPE.BACKUP_JOB,
      entityId: LEASE_ID,
      dedupeKey: 'backup:custom',
    });
    expect(params.p_recipient_user_id).toBe(USER_ID);
    expect(params.p_event_type).toBe('backup.failed');
    expect(params.p_dedupe_key).toBe('backup:custom');
    expect(params.p_legacy_type).toBe('system');
  });
});

describe('planEdgeEmitPlatformNotification', () => {
  it('documents service_role RPC plan for Edge', () => {
    const plan = planEdgeEmitPlatformNotification({
      recipientUserId: USER_ID,
      source: NOTIFICATION_EVENT_SOURCE.LEASES,
      eventType: NOTIFICATION_EVENT_TYPE.LEASE_ENDING,
      title: 'חוזה',
      message: 'מסתיים',
      agencyProfileId: 'cccccccc-dddd-4eee-8fff-111111111111',
      entityType: NOTIFICATION_ENTITY_TYPE.LEASE,
      entityId: LEASE_ID,
    });
    expect(plan.rpc).toBe('emit_platform_notification');
    expect(plan.auth).toBe('service_role');
    expect(plan.params.p_agency_profile_id).toBe('cccccccc-dddd-4eee-8fff-111111111111');
    expect(plan.heldMigrationPath).toContain('migrations-held');
  });
});