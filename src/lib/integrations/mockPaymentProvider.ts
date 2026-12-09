import type { PaymentLinkRequest, PaymentLinkResult, PaymentProvider, PaymentWebhookEvent } from './paymentProvider';
import { ZERO_PAYMENT_CAPABILITIES } from './capabilities';

const issued = new Map<string, PaymentLinkResult>();

/** Local / Vitest only — never register in production catalog as "connected". */
export class MockPaymentProvider implements PaymentProvider {
  readonly slug = 'mock_local';
  readonly capabilities = {
    ...ZERO_PAYMENT_CAPABILITIES,
    supportsPaymentLinks: true,
    supportsWebhooks: true,
  };

  async createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResult> {
    const externalPaymentId = `mock_${req.idempotencyKey}`;
    const result: PaymentLinkResult = {
      providerSlug: this.slug,
      externalPaymentId,
      checkoutUrl: `https://localhost/mock-pay/${externalPaymentId}`,
    };
    issued.set(req.idempotencyKey, result);
    return result;
  }

  async verifyWebhook(): Promise<PaymentWebhookEvent | null> {
    return null;
  }

  simulateSuccess(idempotencyKey: string): PaymentWebhookEvent | null {
    const link = issued.get(idempotencyKey);
    if (!link) return null;
    return {
      providerSlug: this.slug,
      externalTransactionId: link.externalPaymentId,
      amount: 0,
      currency: 'ILS',
      status: 'succeeded',
      raw: { mock: true },
    };
  }
}