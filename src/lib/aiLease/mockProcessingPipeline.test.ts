import { describe, expect, it } from 'vitest';
import {
  enqueueSyntheticFixturesByName,
  enqueueUploads,
  processQueueItem,
  resolveSyntheticFixtureId,
} from './mockProcessingPipeline';

describe('mockProcessingPipeline', () => {
  it('resolves fixture id from upload file name', () => {
    expect(resolveSyntheticFixtureId('synthetic-lease-office-tlv-001.pdf')).toBe(
      'synthetic-lease-office-tlv-001',
    );
    expect(resolveSyntheticFixtureId('noise.bin')).toBeNull();
  });

  it('blocks duplicate fixture in same batch and queue', () => {
    const file1 = new File([''], 'synthetic-lease-office-tlv-001.pdf');
    const file2 = new File([''], 'copy-synthetic-lease-office-tlv-001.docx');
    const first = enqueueUploads([], [file1]);
    const second = enqueueUploads(first.items, [file2]);
    const dup = second.items.find((i) => i.uploadFileName.includes('copy'));
    expect(dup?.status).toBe('duplicate_blocked');
    expect(dup?.duplicateOfQueueId).toBe(first.newIds[0]);
  });

  it('enqueues named fixtures with document kinds', () => {
    const enq = enqueueSyntheticFixturesByName([], [
      { fixtureId: 'synthetic-lease-office-tlv-001', documentKind: 'pdf' },
      { fixtureId: 'synthetic-lease-retail-002', documentKind: 'scan' },
    ]);
    expect(enq.items).toHaveLength(2);
    expect(enq.items[0].documentKind).toBe('pdf');
    expect(enq.items[1].documentKind).toBe('scan');
  });

  it('processes synthetic fixture to ready without external calls', async () => {
    const file = new File(['{}'], 'synthetic-lease-retail-002.pdf');
    const enq = enqueueUploads([], [file]);
    const raw = enq.items[0] as typeof enq.items[0] & { _file: File };
    const processed = await processQueueItem(raw);
    expect(processed.status).toBe('ready');
    expect(processed.extraction?.fixture_id).toBe('synthetic-lease-retail-002');
    expect(processed.reconcile?.hasProposedChanges).toBe(true);
    expect(processed.documentText).toContain('SYNTHETIC');
    expect(processed.providerTrace?.length).toBeGreaterThanOrEqual(2);
    expect(processed.processingProviderId).toBe('nexestate-synthetic-stub');
    expect(processed.attachmentStub?.persist_enabled).toBe(false);
  });
});