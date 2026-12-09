import type { AccountingProvider, IssueDocumentRequest, IssueDocumentResult } from './accountingProvider';
import { ZERO_ACCOUNTING_CAPABILITIES } from './capabilities';

/** Morning / חשבונית ירוקה — local mock only (no API keys in browser). */
export class MorningMockAccountingProvider implements AccountingProvider {
  readonly slug = 'morning';
  readonly capabilities = {
    ...ZERO_ACCOUNTING_CAPABILITIES,
    supportsInvoice: true,
    supportsReceipt: true,
    supportsCreditNote: true,
    supportsPdfDownload: true,
    supportsSandbox: true,
  };

  async issueDocument(req: IssueDocumentRequest): Promise<IssueDocumentResult> {
    return {
      providerSlug: this.slug,
      externalDocumentId: `morning_mock_${req.idempotencyKey.slice(0, 32)}`,
      pdfUrl: undefined,
    };
  }
}