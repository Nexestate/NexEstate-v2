import { isDemoMode } from './services/serviceHelpers';

/** Tenant outbound messaging — requires DB + Edge; demo/QA only until infra PR. */
export function isTenantMessagingProductEnabled(): boolean {
  return isDemoMode();
}

/** Internal secure share links — not implemented; never imply success in production. */
export function isTenantSecureShareEnabled(): boolean {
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