import type { AccountingProviderCapabilities } from './capabilities';

export type AccountingDocumentKind = 'invoice' | 'receipt' | 'tax_invoice' | 'credit_note';

export type IssueDocumentRequest = {
  businessEntityId: string;
  kind: AccountingDocumentKind;
  amount: number;
  currency: string;
  customerName: string;
  lineDescription: string;
  idempotencyKey: string;
};

export type IssueDocumentResult = {
  providerSlug: string;
  externalDocumentId: string;
  pdfUrl?: string;
};

export interface AccountingProvider {
  readonly slug: string;
  readonly capabilities: AccountingProviderCapabilities;
  issueDocument(req: IssueDocumentRequest): Promise<IssueDocumentResult>;
}