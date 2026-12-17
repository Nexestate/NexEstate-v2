import { describe, expect, it } from 'vitest';
import { AI_LEASE_STUB_PROCESSING_PROVIDER, getAiLeaseProcessingProvider } from './processingProvider';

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
});
