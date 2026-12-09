import { isDemoMode } from './services/serviceHelpers';

/** Tenant messaging DB + Edge (`create_tenant_message_batch`, `send-tenant-messages`) — off until migration is applied. */
export function isTenantMessagingDbEnabled(): boolean {
  return !isDemoMode() && import.meta.env.VITE_ENABLE_TENANT_MESSAGING === 'true';
}

export function isTenantMessagingProductEnabled(): boolean {
  return isDemoMode() || isTenantMessagingDbEnabled();
}

/** Secure expiring tenant card links (`create_tenant_card_share`) — off until migration is applied. */
export function isTenantSecureShareEnabled(): boolean {
  return !isDemoMode() && import.meta.env.VITE_ENABLE_TENANT_CARD_SHARE === 'true';
}

/** PDF/print export from browser — allowed in production when user initiates locally. */
export function isTenantSharePrintEnabled(): boolean {
  return true;
}