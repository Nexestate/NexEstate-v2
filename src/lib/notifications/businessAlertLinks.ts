import type { BusinessAlertKind } from './businessRuleScanner';

/** In-app deep links only — no external URLs. */
export function businessAlertDeepLink(kind: BusinessAlertKind, entityId: string): string {
  switch (kind) {
    case 'lease_end':
    case 'annex_renewal_prep':
    case 'option_deadline':
    case 'rent_change_future':
    case 'guarantee_expiry':
    case 'insurance_expiry':
      return `/broker/leases?highlight=${encodeURIComponent(entityId)}`;
    case 'payment_overdue':
      return `/broker/payments?overdue=1&lease=${encodeURIComponent(entityId)}`;
    case 'maintenance_due':
      return `/broker/maintenance?highlight=${encodeURIComponent(entityId)}`;
    case 'open_task':
      return `/broker/tasks?highlight=${encodeURIComponent(entityId)}`;
    case 'future_lease':
      return `/broker/leases?filter=future&highlight=${encodeURIComponent(entityId)}`;
    default:
      return '/broker/notifications';
  }
}