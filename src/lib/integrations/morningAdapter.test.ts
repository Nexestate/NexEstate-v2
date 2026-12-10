import { describe, expect, it } from 'vitest';
import { morningAdapter } from './morningAdapter';

describe('morningAdapter', () => {
  it('returns missing_credentials without network', async () => {
    const result = await morningAdapter.testConnection({});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('missing_credentials');
  });
});