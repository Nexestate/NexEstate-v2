import { describe, expect, it } from 'vitest';
import {
  documentKindLabelHe,
  inferUploadDocumentKind,
  syntheticFixtureUploadFileName,
} from './documentKind';

describe('documentKind', () => {
  it('infers kinds from file names', () => {
    expect(inferUploadDocumentKind('synthetic-lease-office-tlv-001.pdf')).toBe('pdf');
    expect(inferUploadDocumentKind('lease.docx')).toBe('docx');
    expect(inferUploadDocumentKind('synthetic-lease-retail-002.extracted.json')).toBe('json');
    expect(inferUploadDocumentKind('synthetic-lease-warehouse-003-scan.pdf')).toBe('scan');
  });

  it('builds synthetic upload names', () => {
    expect(syntheticFixtureUploadFileName('synthetic-lease-office-tlv-001', 'docx')).toBe(
      'synthetic-lease-office-tlv-001.docx',
    );
    expect(documentKindLabelHe('scan')).toBe('סריקה');
  });
});
