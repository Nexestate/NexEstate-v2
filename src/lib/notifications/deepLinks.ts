import type { NotificationEntityType } from './eventTypes';

const ALLOWED_PREFIXES = [
  '/admin/',
  '/broker/',
  '/buyer/',
  '/sign/',
] as const;

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Reject open redirects and unknown routes. Relative paths only (no protocol-relative).
 */
export function resolveSafeNotificationLink(
  raw: string | null | undefined,
  fallback: string,
): string | undefined {
  if (!raw?.trim()) return undefined;
  const href = raw.trim();
  if (href.includes('://') || href.startsWith('//')) return undefined;
  if (!href.startsWith('/')) return undefined;
  if (href.includes('..')) return undefined;

  const allowed = ALLOWED_PREFIXES.some((p) => href === p.slice(0, -1) || href.startsWith(p));
  if (!allowed) return undefined;

  return href || fallback;
}

export function adminDeepLinkForEntity(
  entityType: NotificationEntityType | string,
  entityId: string,
): string | undefined {
  const id = entityId.trim();
  if (!UUID_SEGMENT.test(id)) return undefined;

  switch (entityType) {
    case 'public_inquiry':
      return `/admin/support?inquiry=${encodeURIComponent(id)}`;
    case 'support_ticket':
      return `/admin/support?ticket=${encodeURIComponent(id)}`;
    case 'lease':
      return `/admin/properties?lease=${encodeURIComponent(id)}`;
    case 'lease_payment':
      return `/broker/payments?payment=${encodeURIComponent(id)}`;
    case 'property_unit':
      return `/broker/properties?unit=${encodeURIComponent(id)}`;
    case 'backup_job':
    case 'system':
      return '/admin/notifications';
    default:
      return undefined;
  }
}