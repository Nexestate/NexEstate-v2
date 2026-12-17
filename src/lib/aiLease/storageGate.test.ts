import { describe, expect, it, vi, afterEach } from 'vitest';
import { buildAiLeaseImportStoragePath } from './aiLeaseStorageUpload';
import { shouldUploadAiLeaseImportToStorage } from './storageGate';

describe('storageGate', () => {
  it('shouldUploadAiLeaseImportToStorage', () => {
    expect(shouldUploadAiLeaseImportToStorage({ storageFlagEnabled: true, isAuthenticated: true, isSyntheticFixtureFileName: false })).toBe(true);
    expect(shouldUploadAiLeaseImportToStorage({ storageFlagEnabled: true, isAuthenticated: true, isSyntheticFixtureFileName: true })).toBe(false);
  });
  it('buildAiLeaseImportStoragePath', () => {
    expect(buildAiLeaseImportStoragePath('u','q','../x.pdf')).toBe('u/imports/q/__x.pdf');
  });
  afterEach(() => vi.unstubAllEnvs());
  it('env off by default', async () => {
    vi.stubEnv('VITE_ENABLE_AI_LEASE_STORAGE','');
    const { isAiLeaseStorageUploadEnabled } = await import('./storageGate');
    expect(isAiLeaseStorageUploadEnabled()).toBe(false);
  });
});
