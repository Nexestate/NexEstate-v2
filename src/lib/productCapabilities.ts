import { isDemoMode } from './services/serviceHelpers';

function envTrue(name: keyof ImportMetaEnv): boolean {
  return import.meta.env[name] === 'true';
}

/** Read-only tenant portal (`/tenant/portal`) — live isolation when Supabase is configured. */
export function isTenantPortalEnabled(): boolean {
  return true;
}

/** Tenant outbound messaging (in-app batch; email only when Edge provider configured). */
export function isTenantMessagingProductEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_TENANT_MESSAGING');
}

/** Secure internal card share (RPC create_tenant_card_share). */
export function isTenantSecureShareEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_TENANT_CARD_SHARE');
}

/** Document vault uploads to tenant-documents bucket. */
export function isTenantDocumentsVaultEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_TENANT_DOCUMENTS');
}

/** Resend/email delivery — never implied in UI until explicitly wired server-side. */
export function isTenantOutboundEmailUiEnabled(): boolean {
  return false;
}

/** Finance Phase B ledger writes — off until explicit owner approval. */
export function isFinanceLedgerEnabled(): boolean {
  return !isDemoMode() && import.meta.env.VITE_ENABLE_FINANCE_LEDGER === 'true';
}

/** Read-only ledger views. Independent of the write flag; demo mode stays local. */
export function isFinanceLedgerReadEnabled(): boolean {
  return !isDemoMode();
}

/** PDF/print export from browser — allowed in production when user initiates locally. */
export function isTenantSharePrintEnabled(): boolean {
  return true;
}

/** Phase 10 — סרטוני מודעות + גלריה ציבורית (Wave A). */
export function isMarketingVideoProductEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_MARKETING_VIDEO');
}

/** Phase 10 — פיד Reels ציבורי. */
export function isPropertyReelsFeedEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_PROPERTY_REELS');
}

/** Checkpoint B — סטודיו וידאו (ייצוא בדפדפן, ללא שירותי AI בתשלום). */
export function isVideoStudioProductEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_VIDEO_STUDIO');
}

/** AI lease import — local PDF/DOCX extraction; no lease writes until persist flag. */
export function isAiLeaseImportPilotEnabled(): boolean {
  return true;
}

/** Persist approved lease diffs to Supabase — off until explicit owner approval. */
export function isAiLeasePersistToDatabaseEnabled(): boolean {
  return envTrue('VITE_ENABLE_AI_LEASE_PERSIST');
}

export { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './aiLease/storageGate';