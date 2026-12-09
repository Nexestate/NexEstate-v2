import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  dedupeRecipients,
  buildIdempotencyKey,
  sendTenantMessagesMock,
  readMessageLog,
} from './tenantMessaging';

describe('tenantMessaging', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      clear: () => store.clear(),
    });
  });

  it('dedupes recipient ids', () => {
    const out = dedupeRecipients([
      { tenantId: 'a', tenantName: 'A' },
      { tenantId: 'a', tenantName: 'A2' },
      { tenantId: 'b', tenantName: 'B' },
    ]);
    expect(out).toHaveLength(2);
  });

  it('blocks duplicate send within window', () => {
    const draft = {
      idempotencyKey: buildIdempotencyKey({
        recipientIds: ['t1'],
        subject: 's',
        body: 'b',
      }),
      kind: 'general' as const,
      channel: 'in_app' as const,
      subject: 's',
      body: 'b',
      recipientIds: ['t1'],
    };
    sendTenantMessagesMock(draft);
    expect(() => sendTenantMessagesMock(draft)).toThrow('duplicate_send');
    expect(readMessageLog()).toHaveLength(1);
  });
});