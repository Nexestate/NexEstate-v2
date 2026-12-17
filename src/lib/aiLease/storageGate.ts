import { isDemoMode } from '../services/serviceHelpers';
function envTrue(name: keyof ImportMetaEnv): boolean { return import.meta.env[name] === 'true'; }
export function isAiLeaseStorageUploadEnabled(): boolean { return !isDemoMode() && envTrue('VITE_ENABLE_AI_LEASE_STORAGE'); }
export function shouldUploadAiLeaseImportToStorage(input: { storageFlagEnabled: boolean; isAuthenticated: boolean; isSyntheticFixtureFileName: boolean }): boolean {
  if (!input.storageFlagEnabled || !input.isAuthenticated || input.isSyntheticFixtureFileName) return false;
  return true;
}
