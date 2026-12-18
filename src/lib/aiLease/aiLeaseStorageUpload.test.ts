import { describe, expect, it } from 'vitest';
import {
  buildAiLeaseImportStoragePath,
  humanStorageErrorHe,
  isStorageObjectKeySafe,
  technicalStorageFileName,
} from './aiLeaseStorageUpload';

describe('buildAiLeaseImportStoragePath', () => {
  it('uses a technical ASCII object name and ignores the original Hebrew filename', () => {
    const path = buildAiLeaseImportStoragePath('user-1', 'q-abc', 'חוזה שכירות — נועה.pdf');
    expect(path).toBe('user-1/imports/q-abc/original.pdf');
    expect(path).not.toMatch(/[\u0590-\u05FF]/);
    expect(isStorageObjectKeySafe(path)).toBe(true);
  });

  it('scopes objects under user and queue id', () => {
    const path = buildAiLeaseImportStoragePath(
      'user-1',
      'q-abc',
      'synthetic-lease-office-tlv-001.pdf',
    );
    expect(path).toBe('user-1/imports/q-abc/original.pdf');
  });

  it('strips path traversal from file names', () => {
    const path = buildAiLeaseImportStoragePath('u', 'q', '../secret.pdf');
    expect(path).not.toContain('..');
    expect(path.endsWith('original.pdf')).toBe(true);
  });

  it('maps Hebrew, spaces and special characters to a safe key', () => {
    expect(technicalStorageFileName('חוזה (סופי)! @.PDF')).toBe('original.pdf');
    expect(technicalStorageFileName('Lease File.docx')).toBe('original.docx');
    expect(isStorageObjectKeySafe(buildAiLeaseImportStoragePath('u', 'q', 'a b.pdf'))).toBe(true);
  });
});

describe('humanStorageErrorHe', () => {
  it('hides technical details and storage paths from the user', () => {
    const he = humanStorageErrorHe('Invalid key: user-1/imports/q-abc/חוזה.pdf');
    expect(he).toContain('לא ניתן לשמור');
    expect(he).not.toContain('Invalid key');
    expect(he).not.toContain('user-1');
    expect(he).not.toContain('/');
  });
});
