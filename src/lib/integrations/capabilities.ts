/** Capability flags per provider — set only from verified adapter tests. */

export type PaymentProviderCapabilities = {
  supportsPaymentLinks: boolean;
  supportsRecurringPayments: boolean;
  supportsRefunds: boolean;
  supportsBit: boolean;
  supportsCardPayments: boolean;
  supportsInstallments: boolean;
  supportsWebhooks: boolean;
};

export type AccountingProviderCapabilities = {
  supportsInvoice: boolean;
  supportsReceipt: boolean;
  supportsTaxInvoice: boolean;
  supportsCreditNote: boolean;
  supportsPdfDownload: boolean;
  supportsWebhooks: boolean;
  supportsMultiBusiness: boolean;
};

export const ZERO_PAYMENT_CAPABILITIES: PaymentProviderCapabilities = {
  supportsPaymentLinks: false,
  supportsRecurringPayments: false,
  supportsRefunds: false,
  supportsBit: false,
  supportsCardPayments: false,
  supportsInstallments: false,
  supportsWebhooks: false,
};

export const ZERO_ACCOUNTING_CAPABILITIES: AccountingProviderCapabilities = {
  supportsInvoice: false,
  supportsReceipt: false,
  supportsTaxInvoice: false,
  supportsCreditNote: false,
  supportsPdfDownload: false,
  supportsWebhooks: false,
  supportsMultiBusiness: false,
};