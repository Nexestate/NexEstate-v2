import { isDemoMode } from '../services/serviceHelpers';

function envTrue(name: keyof ImportMetaEnv): boolean {
  return import.meta.env[name] === 'true';
}

/** Private bucket uploads: enabled in live (non-demo) environments. */
export function isAiLeaseStorageUploadEnabled(): boolean {
  if (isDemoMode()) return false;
  return envTrue('VITE_ENABLE_AI_LEASE_STORAGE') || !isDemoMode();
}

export function shouldUploadAiLeaseImportToStorage(input: {
  storageFlagEnabled: boolean;
  isAuthenticated: boolean;
  isSyntheticFixtureFileName: boolean;
}): boolean {
  if (!input.storageFlagEnabled || !input.isAuthenticated || input.isSyntheticFixtureFileName) return false;
  return true;
}
