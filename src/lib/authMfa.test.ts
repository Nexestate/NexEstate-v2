import { describe, expect, it } from 'vitest';
import { mfaChallengeRequired } from './authMfa';

describe('mfaChallengeRequired', () => {
  it('requires a challenge only when aal2 is enrolled and not yet satisfied', () => {
    expect(mfaChallengeRequired({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
    expect(mfaChallengeRequired({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
    expect(mfaChallengeRequired({ currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
    expect(mfaChallengeRequired(null)).toBe(false);
  });
});
