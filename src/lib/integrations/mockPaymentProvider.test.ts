import { describe, expect, it } from 'vitest';
import { MockPaymentProvider } from './mockPaymentProvider';

describe('MockPaymentProvider', () => {
  it('returns stable checkout url per idempotency key', async () => {
    const p = new MockPaymentProvider();
    const a = await p.createPaymentLink({
      businessEntityId: 'biz-1',
      amount: 100,
      currency: 'ILS',
      description: 'rent',
      idempotencyKey: 'key-1',
    });
    const b = await p.createPaymentLink({
      businessEntityId: 'biz-1',
      amount: 100,
      currency: 'ILS',
      description: 'rent',
      idempotencyKey: 'key-1',
    });
    expect(a.checkoutUrl).toBe(b.checkoutUrl);
    expect(p.simulateSuccess('key-1')?.status).toBe('succeeded');
  });
});