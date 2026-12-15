import { describe, expect, it } from 'vitest';
import { sanitizeInternalNext } from './safeLoginRedirect';

describe('sanitizeInternalNext', () => {
  it('allows settings support deep link', () => {
    expect(sanitizeInternalNext('/broker/settings?tab=support')).toBe('/broker/settings?tab=support');
  });
  it('blocks external and signing paths', () => {
    expect(sanitizeInternalNext('https://evil.test')).toBeNull();
    expect(sanitizeInternalNext('/sign/secret-token')).toBeNull();
  });
});