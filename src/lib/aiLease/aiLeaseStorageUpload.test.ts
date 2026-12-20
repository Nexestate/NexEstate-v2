import { describe, expect, it } from 'vitest';
import {
  buildAiLeaseImportStoragePath,
  classifyStorageError,
  contentTypeFor,
  humanStorageErrorHe,
  isStorageObjectKeySafe,
  sanitizeStoragePathSegment,
  sanitizeStorageUserMessage,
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

  it('hex-encodes unsafe queue ids from older jobs', () => {
    const encoded = sanitizeStoragePathSegment('חוזה ישן');
    expect(encoded).toMatch(/^[A-Za-z0-9._-]+$/);
    const path = buildAiLeaseImportStoragePath('user-1', 'חוזה ישן', 'a.pdf');
    expect(isStorageObjectKeySafe(path)).toBe(true);
    expect(path).not.toMatch(/[\u0590-\u05FF]/);
  });
});

describe('humanStorageErrorHe', () => {
  it('hides technical details and storage paths from the user', () => {
    const he = humanStorageErrorHe('Invalid key: user-1/imports/q-abc/חוזה.pdf');
    expect(he).toContain('לשמור');
    expect(he).not.toContain('Invalid key');
    expect(he).not.toContain('user-1');
    expect(he).not.toContain('/');
  });

  it('maps profile-table permission failures without exposing table names', () => {
    const he = humanStorageErrorHe('permission denied for table broker_public_profiles');
    expect(he).toContain('הרשאה');
    expect(he).not.toContain('broker_public_profiles');
    expect(classifyStorageError('permission denied for table broker_public_profiles')).toBe('rls');
  });

  it('does not treat every invalid token as an invalid key', () => {
    expect(humanStorageErrorHe('Invalid JWT')).toContain('להתחבר');
  });
});

describe('contentTypeFor', () => {
  it('forces application/pdf even when the browser leaves the type empty', () => {
    const file = new File(['%PDF'], 'הסכם.pdf', { type: '' });
    expect(contentTypeFor(file)).toBe('application/pdf');
  });
});

describe('sanitizeStorageUserMessage', () => {
  it('replaces stale Invalid key messages restored from local drafts', () => {
    expect(sanitizeStorageUserMessage('Invalid key: user/imports/q/הסכם.pdf')).toBe(
      'לא הצלחנו לשמור את המסמך בשרת. ניתן להמשיך בבדיקת הנתונים ולנסות לשמור שוב בהמשך.',
    );
  });
});
