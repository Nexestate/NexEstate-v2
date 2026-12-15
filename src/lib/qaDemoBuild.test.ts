import { describe, expect, it } from 'vitest';

/**
 * Production / Vercel builds must never set VITE_QA_DEMO.
 * Local QA uses scripts/build-qa.mjs which forces VITE_QA_DEMO=true and clears Supabase keys.
 */
describe('QA demo build gate', () => {
  it('unit test env forces VITE_QA_DEMO so demo auth is isolated from production env files', () => {
    expect(import.meta.env.VITE_QA_DEMO).toBe('true');
  });
});
