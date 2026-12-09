import type { AccountingProvider, IssueDocumentRequest, IssueDocumentResult } from './accountingProvider';
import { ZERO_ACCOUNTING_CAPABILITIES } from './capabilities';

export class MockAccountingProvider implements AccountingProvider {
  readonly slug = 'mock_local';
  readonly capabilities = {
    ...ZERO_ACCOUNTING_CAPABILITIES,
    supportsInvoice: true,
    supportsReceipt: true,
    supportsPdfDownload: true,
  };

  async issueDocument(req: IssueDocumentRequest): Promise<IssueDocumentResult> {
    return {
      providerSlug: this.slug,
      externalDocumentId: `mock_doc_${req.idempotencyKey}`,
      pdfUrl: undefined,
    };
  }
}