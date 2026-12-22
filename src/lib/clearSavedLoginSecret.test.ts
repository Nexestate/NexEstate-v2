import { describe, expect, it } from 'vitest';
import { clearSavedLoginSecret } from './clearSavedLoginSecret';

describe('clearSavedLoginSecret', () => {
  it('removes only the legacy password key', () => {
    localStorage.setItem('nexestate-remember-login', JSON.stringify({ email: 'a@b.c', password: 'secret' }));
    localStorage.setItem('nexestate-theme', 'dark');
    localStorage.setItem('nexestate-demo-user', '{"id":"demo"}');
    clearSavedLoginSecret();
    expect(localStorage.getItem('nexestate-remember-login')).toBeNull();
    expect(localStorage.getItem('nexestate-theme')).toBe('dark');
    expect(localStorage.getItem('nexestate-demo-user')).toBe('{"id":"demo"}');
  });
});
