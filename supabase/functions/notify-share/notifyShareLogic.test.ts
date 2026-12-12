import { describe, expect, it } from 'vitest';
import { getShareAccessEmail } from '../_shared/email-templates';
import {
  deliveryKey,
  escapeHtml,
  isActive,
  isPlainEmail,
  neutralizeLinks,
  NOTIFY_LIMITS,
  parseNotifyRequest,
  targetKeyPrefix,
} from './notifyShareLogic';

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

  it('accepts only one bare recipient address', () => {
    expect(isPlainEmail('guest@example.co.il')).toBe(true);
    expect(isPlainEmail('Verify at evil.example <victim@x.com>')).toBe(false);
    expect(isPlainEmail('a@x.com,b@y.com')).toBe(false);
    expect(isPlainEmail('a@x.com;b@y.com')).toBe(false);
    expect(isPlainEmail('a b@x.com')).toBe(false);
    expect(isPlainEmail(`${'a'.repeat(250)}@x.com`)).toBe(false);
  });

  it('defuses auto-linking in user text and caps its length', () => {
    const out = neutralizeLinks('Account locked – verify at https://evil.example/login or www.evil.co.il, mail x@evil.io', 200);
    expect(out).not.toMatch(/https?:\/\//);
    expect(out).not.toMatch(/[\w-]\.[a-z]{2,}/i);
    expect(out).not.toMatch(/@[a-z]/i);
    expect(neutralizeLinks('דירה ברחוב הרצל 5, חיפה', 80)).toBe('דירה ברחוב הרצל 5, חיפה');
    expect(neutralizeLinks('x'.repeat(200), 80)).toHaveLength(80);
  });

  it('the share email renders escaped values only', () => {
    const html = getShareAccessEmail({
      recipientName: '',
      recipientEmail: escapeHtml('guest@example.com'),
      sharedByName: escapeHtml('<b>NexEstate Support</b>'),
      entityType: 'נכס',
      entityName: escapeHtml(neutralizeLinks('<img src=x onerror=alert(1)> evil.example', 120)),
      permissionLevel: 'צפייה',
      accessLink: escapeHtml('https://nexestate.co/login'),
      isInvitation: false,
    });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>NexEstate');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('אם אינך מכיר/ה את השולח/ת');
  });

  it('treats missing expiry as active and past expiry as inactive', () => {
    expect(isActive(null)).toBe(true);
    expect(isActive('2000-01-01T00:00:00Z')).toBe(false);
  });
});
