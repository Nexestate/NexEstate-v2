import { isDemoMode } from './services/serviceHelpers';

/** Tenant messaging DB + Edge (`create_tenant_message_batch`, `send-tenant-messages`) — off until migration is applied. */
export function isTenantMessagingDbEnabled(): boolean {
  return !isDemoMode() && import.meta.env.VITE_ENABLE_TENANT_MESSAGING === 'true';
}

export function isTenantMessagingProductEnabled(): boolean {
  return isDemoMode() || isTenantMessagingDbEnabled();
}

/** Internal secure share links — not implemented; never imply success in production. */
export function isTenantSecureShareEnabled(): boolean {
  return false;
}

/** PDF/print export from browser — allowed in production when user initiates locally. */
export function isTenantSharePrintEnabled(): boolean {
  return true;
}