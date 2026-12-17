import { isDemoMode } from './services/serviceHelpers';

function envTrue(name: keyof ImportMetaEnv): boolean {
  return import.meta.env[name] === 'true';
}

/** Read-only tenant portal MVP (`/tenant/portal`). */
export function isTenantPortalEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_TENANT_PORTAL');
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

/** Finance Phase B ledger (charges / receipts / allocations) — DB-only, behind flag until migrations are approved. */
export function isFinanceLedgerEnabled(): boolean {
  return !isDemoMode() && import.meta.env.VITE_ENABLE_FINANCE_LEDGER === 'true';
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

/** WP-AI-LEASE שלב 1 — ייבוא חוזים סינתטי, ללא ספק AI חיצוני וללא כתיבה ל-DB. */
export function isAiLeaseImportPilotEnabled(): boolean {
  return isDemoMode() || envTrue('VITE_ENABLE_AI_LEASE_IMPORT') || import.meta.env.DEV;
}

/** Persist approved lease diffs to Supabase — disabled until Production wave #149. */
export function isAiLeasePersistToDatabaseEnabled(): boolean {
  return envTrue('VITE_ENABLE_AI_LEASE_PERSIST');
}

export { isAiLeaseStorageUploadEnabled, shouldUploadAiLeaseImportToStorage } from './aiLease/storageGate';