import { isDemoMode } from './services/serviceHelpers';

/** Tenant outbound messaging — requires DB + Edge; demo/QA only until infra PR. */
export function isTenantMessagingProductEnabled(): boolean {
  return isDemoMode();
}

/** Internal secure share links — not implemented; never imply success in production. */
export function isTenantSecureShareEnabled(): boolean {
  return false;
}

/** PDF/print export from browser — allowed in production when user initiates locally. */
export function isTenantSharePrintEnabled(): boolean {
  return true;
}