import { describe, expect, it } from 'vitest';
import type { AppNotification } from '../../types/domain';
import { emitNotificationDedupeKey, uniqueNotificationsById } from './notificationsService';

describe('emitNotificationDedupeKey', () => {
  it('joins source and event type', () => {
    expect(
      emitNotificationDedupeKey({ source: 'public_inquiry', eventType: 'created' }),
    ).toBe('public_inquiry:created');
  });

  it('appends entity type and id when provided', () => {
    expect(
      emitNotificationDedupeKey({
        source: 'c2',
        eventType: 'delivery_failed',
        entityType: 'inquiry',
        entityId: 'abc-123',
      }),
    ).toBe('c2:delivery_failed:inquiry:abc-123');
  });

  it('trims segment whitespace', () => {
    expect(
      emitNotificationDedupeKey({
        source: ' admin ',
        eventType: ' ping ',
        entityType: ' ticket ',
        entityId: ' 9 ',
      }),
    ).toBe('admin:ping:ticket:9');
  });
});

describe('uniqueNotificationsById', () => {
  const sample = (id: string, created_at: string): AppNotification => ({
    id,
    type: 'system',
    title: id,
    message: '',
    severity: 'info',
    is_read: false,
    created_at,
  });

  it('keeps first row per id in input order', () => {
    const input = [
      sample('a', '2026-01-03T00:00:00Z'),
      sample('b', '2026-01-02T00:00:00Z'),
      sample('a', '2026-01-01T00:00:00Z'),
    ];
    const out = uniqueNotificationsById(input);
    expect(out.map((n) => n.id)).toEqual(['a', 'b']);
    expect(out[0].created_at).toBe('2026-01-03T00:00:00Z');
  });
});