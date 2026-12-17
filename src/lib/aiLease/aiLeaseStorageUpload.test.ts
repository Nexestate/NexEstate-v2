import { describe, expect, it } from 'vitest';
import { buildAiLeaseImportStoragePath } from './aiLeaseStorageUpload';

describe('buildAiLeaseImportStoragePath', () => {
  it('scopes objects under user and queue id', () => {
    const path = buildAiLeaseImportStoragePath(
      'user-1',
      'q-abc',
      'synthetic-lease-office-tlv-001.pdf',
    );
    expect(path).toBe('user-1/imports/q-abc/synthetic-lease-office-tlv-001.pdf');
  });

  it('strips path traversal from file names', () => {
    const path = buildAiLeaseImportStoragePath('u', 'q', '../secret.pdf');
    expect(path).not.toContain('..');
    expect(path.endsWith('secret.pdf')).toBe(true);
  });
});