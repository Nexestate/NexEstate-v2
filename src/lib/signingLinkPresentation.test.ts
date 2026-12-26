import { describe, expect, it } from 'vitest';
import { presentSigningLink } from './signingLinkPresentation';
import type { SigningLink } from '../types/domain';

const base = (patch: Partial<SigningLink & { sent_at?: string | null }>): SigningLink & { sent_at?: string | null } =>
  ({
    id: '1',
    token: 'tok',
    status: 'pending',
    property_id: null,
    broker_id: 'b',
    client_name: 'c',
    ...patch,
  }) as SigningLink & { sent_at?: string | null };

describe('presentSigningLink', () => {
  it.each([
    ['opened', 'נפתח'],
    ['declined', 'נדחה'],
    ['revoked', 'בוטל'],
    ['expired', 'פג תוקף'],
  ] as const)('shows the lifecycle for %s', (status, label) => {
    expect(presentSigningLink(base({ status })).lifecycleLabel).toContain(label);
  });

  it('pending without sent_at is not labeled as emailed', () => {
    const p = presentSigningLink(base({ status: 'pending' }));
    expect(p.lifecycleLabel).toContain('מוכן לשליחה');
    expect(p.inviteDeliveryLabel).toContain('טרם נשלח');
  });

  it('sent status without sent_at warns manual share', () => {
    const p = presentSigningLink(base({ status: 'sent' }));
    expect(p.lifecycleLabel).toContain('לא אומת מייל');
  });

  it('sent_at implies email delivery', () => {
    const p = presentSigningLink(base({ status: 'sent', sent_at: new Date().toISOString() }));
    expect(p.lifecycleLabel).toContain('ממתין לחתימה');
    expect(p.inviteDeliveryLabel).toContain('נמסר לספק המייל');
  });
});