import { describe, expect, it, vi, afterEach } from 'vitest';
import { buildAiLeaseImportStoragePath } from './aiLeaseStorageUpload';
import { shouldUploadAiLeaseImportToStorage } from './storageGate';

describe('storageGate', () => {
  it('shouldUploadAiLeaseImportToStorage', () => {
    expect(shouldUploadAiLeaseImportToStorage({ storageFlagEnabled: true, isAuthenticated: true, isSyntheticFixtureFileName: false })).toBe(true);
    expect(shouldUploadAiLeaseImportToStorage({ storageFlagEnabled: true, isAuthenticated: true, isSyntheticFixtureFileName: true })).toBe(false);
  });
  it('buildAiLeaseImportStoragePath', () => {
    expect(buildAiLeaseImportStoragePath('u','q','../x.pdf')).toBe('u/imports/q/original.pdf');
  });
  afterEach(() => vi.unstubAllEnvs());
  it('storage upload stays off in demo mode', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_QA_DEMO', 'true');
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    vi.stubEnv('VITE_ENABLE_AI_LEASE_STORAGE', '');
    const { isAiLeaseStorageUploadEnabled } = await import('./storageGate');
    expect(isAiLeaseStorageUploadEnabled()).toBe(false);
  });
});
