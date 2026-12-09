import type { PaymentProviderCapabilities } from './capabilities';

export type PaymentLinkRequest = {
  businessEntityId: string;
  amount: number;
  currency: string;
  description: string;
  idempotencyKey: string;
  tenantId?: string;
  chargeIds?: string[];
};

export type PaymentLinkResult = {
  providerSlug: string;
  externalPaymentId: string;
  checkoutUrl: string;
};

export type PaymentWebhookEvent = {
  providerSlug: string;
  externalTransactionId: string;
  amount: number;
  currency: string;
  status: 'succeeded' | 'failed' | 'pending';
  raw: unknown;
};

export interface PaymentProvider {
  readonly slug: string;
  readonly capabilities: PaymentProviderCapabilities;
  createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResult>;
  verifyWebhook(headers: Record<string, string>, body: string): Promise<PaymentWebhookEvent | null>;
}