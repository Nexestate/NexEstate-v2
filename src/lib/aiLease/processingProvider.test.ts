import { describe, expect, it } from 'vitest';
import {
  AI_LEASE_MOCK_OCR_PROVIDER,
  AI_LEASE_STUB_PROCESSING_PROVIDER,
  getAiLeaseProcessingProvider,
  resolveProcessingProviderIdForFileName,
} from './processingProvider';

describe('processingProvider stub', () => {
  it('returns local stub without network', async () => {
    const ingest = await AI_LEASE_STUB_PROCESSING_PROVIDER.runIngestStub({
      fileName: 'synthetic-lease-office-tlv-001.pdf',
      documentKind: 'pdf',
    });
    expect(ingest.providerId).toBe('nexestate-synthetic-stub');
    const extract = await AI_LEASE_STUB_PROCESSING_PROVIDER.runExtractStub({
      fileName: 'synthetic-lease-office-tlv-001.pdf',
      documentKind: 'pdf',
      fixtureId: 'synthetic-lease-office-tlv-001',
    });
    expect(extract.fixtureId).toBe('synthetic-lease-office-tlv-001');
    expect(getAiLeaseProcessingProvider('unknown')).toBe(AI_LEASE_STUB_PROCESSING_PROVIDER);
  });

  it('routes synthetic fixture file names to stub provider id', () => {
    expect(resolveProcessingProviderIdForFileName('synthetic-lease-office-tlv-001.pdf')).toBe(
      AI_LEASE_STUB_PROCESSING_PROVIDER.id,
    );
    expect(resolveProcessingProviderIdForFileName('unknown-contract.pdf')).toBe(
      'nexestate-local-extract',
    );
  });

  it('mock OCR ingest uses Hebrew trace without external API', async () => {
    const scan = await AI_LEASE_MOCK_OCR_PROVIDER.runIngestStub({
      fileName: 'scan-only.pdf',
      documentKind: 'scan',
    });
    expect(scan.messageHe).toContain('קריאת סריקה לדוגמה');
  });
});