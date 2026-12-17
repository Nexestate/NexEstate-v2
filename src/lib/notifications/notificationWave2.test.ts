import { describe, expect, it } from 'vitest';
import { buildNotificationDedupeKey } from './dedupe';
import { adminDeepLinkForEntity, resolveSafeNotificationLink } from './deepLinks';
import { formatNotificationForViewer } from './messages';
import { assertRecipientAllowedForEvent, EVENT_AUDIENCE } from './permissions';
import {
  preferenceKeyForEvent,
  shouldDeliverInAppForEvent,
  DEFAULT_EXTENDED_NOTIFICATION_PREFS,
  legacyTypeEnabledInPrefs,
} from './preferences';
import { normalizeEmitPayload } from './emitPayload';
import { notificationEventFamily } from './eventFamilies';
import { NOTIFICATION_EVENT_TYPE, NOTIFICATION_SEVERITY_KIND } from './eventTypes';

const INQUIRY_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('buildNotificationDedupeKey', () => {
  it('includes optional agency scope before entity', () => {
    expect(
      buildNotificationDedupeKey({
        source: 'public_inquiry',
        eventType: 'inquiry.created',
        scopeId: 'agency-1',
        entityType: 'public_inquiry',
        entityId: INQUIRY_ID,
      }),
    ).toBe(`public_inquiry:inquiry.created:scope:agency-1:public_inquiry:${INQUIRY_ID}`);
  });
});

describe('resolveSafeNotificationLink', () => {
  it('allows admin and broker relative paths', () => {
    expect(resolveSafeNotificationLink('/admin/support', '/admin/notifications')).toBe(
      '/admin/support',
    );
    expect(resolveSafeNotificationLink('/broker/settings?tab=support', '/x')).toBe(
      '/broker/settings?tab=support',
    );
  });

  it('blocks external and traversal', () => {
    expect(resolveSafeNotificationLink('https://evil.test', '/admin')).toBeUndefined();
    expect(resolveSafeNotificationLink('/admin/../etc', '/admin')).toBeUndefined();
    expect(resolveSafeNotificationLink('/evil/path', '/admin')).toBeUndefined();
  });
});

describe('adminDeepLinkForEntity', () => {
  it('builds inquiry support link for valid uuid', () => {
    expect(adminDeepLinkForEntity('public_inquiry', INQUIRY_ID)).toBe(
      `/admin/support?inquiry=${INQUIRY_ID}`,
    );
  });

  it('rejects invalid ids', () => {
    expect(adminDeepLinkForEntity('public_inquiry', 'not-a-uuid')).toBeUndefined();
  });
});

describe('formatNotificationForViewer', () => {
  it('hides technical detail from brokers', () => {
    const out = formatNotificationForViewer(
      {
        title: 'כשל משלוח',
        message: 'לא ניתן לשלוח מייל.',
        technicalDetail: 'resend_code=550',
        eventType: NOTIFICATION_EVENT_TYPE.EMAIL_DELIVERY_FAILED,
      },
      'broker',
    );
    expect(out.technicalDetail).toBeUndefined();
  });

  it('shows technical detail for platform admins', () => {
    const out = formatNotificationForViewer(
      {
        title: 'כשל משלוח',
        message: 'לא ניתן לשלוח מייל.',
        technicalDetail: 'resend_code=550',
      },
      'admin',
    );
    expect(out.technicalDetail).toBe('resend_code=550');
  });

  it('distinguishes planned maintenance vs outage copy', () => {
    const planned = formatNotificationForViewer(
      {
        title: 'חלון תחזוקה',
        message: 'עדכון שרתים.',
        severityKind: NOTIFICATION_SEVERITY_KIND.PLANNED_MAINTENANCE,
        eventType: NOTIFICATION_EVENT_TYPE.MAINTENANCE_PLANNED,
      },
      'admin',
    );
    expect(planned.title).toContain('תחזוקה מתוכננת');

    const outage = formatNotificationForViewer(
      {
        title: 'שיבוש זמני',
        message: '',
        severityKind: NOTIFICATION_SEVERITY_KIND.UNEXPECTED_OUTAGE,
        eventType: NOTIFICATION_EVENT_TYPE.SYSTEM_OUTAGE,
      },
      'admin',
    );
    expect(outage.title).toContain('תקלה בלתי צפויה');
    expect(outage.message).toContain('שחזור');
  });
});

describe('permissions / tenant isolation', () => {
  const allowed = new Set(['user-a', 'user-b']);

  it('platform inquiry events require admin role', () => {
    expect(
      assertRecipientAllowedForEvent(NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED, {
        recipientRole: 'admin',
        recipientUserId: 'user-a',
        allowedUserIds: allowed,
      }),
    ).toBe(true);
    expect(
      assertRecipientAllowedForEvent(NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED, {
        recipientRole: 'broker',
        recipientUserId: 'user-a',
        allowedUserIds: allowed,
      }),
    ).toBe(false);
  });

  it('agency lease events require agency scope and membership list', () => {
    expect(
      assertRecipientAllowedForEvent(NOTIFICATION_EVENT_TYPE.LEASE_ENDING, {
        recipientRole: 'broker',
        recipientUserId: 'user-a',
        allowedUserIds: allowed,
        agencyProfileId: 'agency-1',
      }),
    ).toBe(true);
    expect(
      assertRecipientAllowedForEvent(NOTIFICATION_EVENT_TYPE.LEASE_ENDING, {
        recipientRole: 'broker',
        recipientUserId: 'user-c',
        allowedUserIds: allowed,
        agencyProfileId: 'agency-1',
      }),
    ).toBe(false);
  });

  it('covers all event types with an audience', () => {
    for (const value of Object.values(NOTIFICATION_EVENT_TYPE)) {
      expect(EVENT_AUDIENCE[value]).toBeDefined();
    }
  });
});

describe('preferences', () => {
  it('respects per-event toggles', () => {
    const prefs = { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, inquiryAlerts: false };
    expect(shouldDeliverInAppForEvent(NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED, prefs)).toBe(
      false,
    );
    expect(preferenceKeyForEvent(NOTIFICATION_EVENT_TYPE.BACKUP_FAILED)).toBe('systemAlerts');
  });

  it('bridges legacy notification types for push hook', () => {
    const prefs = { ...DEFAULT_EXTENDED_NOTIFICATION_PREFS, systemAlerts: false };
    expect(legacyTypeEnabledInPrefs('system', prefs)).toBe(false);
  });
});

describe('notificationEventFamily', () => {
  it('uses event_type when present', () => {
    expect(
      notificationEventFamily({
        id: '1',
        type: 'system',
        title: '',
        message: '',
        severity: 'info',
        is_read: false,
        created_at: '',
        event_type: NOTIFICATION_EVENT_TYPE.INQUIRY_CREATED,
      }),
    ).toBe('comms');
  });

  it('falls back to legacy type', () => {
    expect(
      notificationEventFamily({
        id: '1',
        type: 'lease',
        title: '',
        message: '',
        severity: 'info',
        is_read: false,
        created_at: '',
      }),
    ).toBe('leases');
  });
});

describe('normalizeEmitPayload', () => {
  it('assigns dedupe key and legacy type', () => {
    const normalized = normalizeEmitPayload({
      recipientUserId: 'user-a',
      source: 'comms_c2',
      eventType: NOTIFICATION_EVENT_TYPE.INBOUND_REPLY_RECEIVED,
      title: 'תשובה',
      message: 'לקוח השיב.',
      entityType: 'support_ticket',
      entityId: INQUIRY_ID,
    });
    expect(normalized.legacyType).toBe('support');
    expect(normalized.dedupeKey).toContain('inbound_reply.received');
  });
});