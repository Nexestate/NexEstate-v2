import { describe, expect, it } from 'vitest';
import { deliveryKey, escapeHtml, isActive, NOTIFY_LIMITS, parseNotifyRequest, targetKeyPrefix } from './notifyShareLogic';

const ID = '22222222-2222-4222-8222-222222222222';

describe('parseNotifyRequest', () => {
  it('accepts exactly one record id', () => {
    expect(parseNotifyRequest({ inviteId: ID })).toEqual({ kind: 'invite', id: ID });
    expect(parseNotifyRequest({ shareId: ID })).toEqual({ kind: 'share', id: ID });
  });

  it('rejects client-supplied recipients, both ids, or malformed ids', () => {
    expect(parseNotifyRequest({ recipientEmail: 'x@example.com', entityId: ID })).toBeNull();
    expect(parseNotifyRequest({ inviteId: ID, shareId: ID })).toBeNull();
    expect(parseNotifyRequest({ inviteId: ID, subject: 'x', accessLink: 'https://evil.example' })).toBeNull();
    expect(parseNotifyRequest({ inviteId: 'not-a-uuid' })).toBeNull();
    expect(parseNotifyRequest(null)).toBeNull();
  });
});

describe('delivery keys', () => {
  it('repeat requests inside the cooldown share a key; later ones do not', () => {
    const ref = { kind: 'invite' as const, id: ID };
    const t = 1_800_000_000_000;
    expect(deliveryKey(ref, t)).toBe(deliveryKey(ref, t + 1000));
    expect(deliveryKey(ref, t)).not.toBe(deliveryKey(ref, t + NOTIFY_LIMITS.targetCooldownMs));
    expect(deliveryKey(ref, t).startsWith(targetKeyPrefix(ref))).toBe(true);
  });
});

describe('helpers', () => {
  it('escapes markup', () => {
    expect(escapeHtml('<a href="https://evil.example">x</a> & \'')).toBe(
      '&lt;a href=&quot;https://evil.example&quot;&gt;x&lt;/a&gt; &amp; &#39;',
    );
  });

  it('treats missing expiry as active and past expiry as inactive', () => {
    expect(isActive(null)).toBe(true);
    expect(isActive('2000-01-01T00:00:00Z')).toBe(false);
  });
});
