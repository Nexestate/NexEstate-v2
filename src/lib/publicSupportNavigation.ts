import type { Profile } from '../types';

/** Where anonymous or signed-in users should land for “support” intents (no duplicate systems). */
export function resolvePublicSupportPath(user: Profile | null | undefined): string {
  if (!user) return '/contact?intent=support';
  switch (user.role) {
    case 'admin':
    case 'superadmin':
      return '/admin/support';
    case 'buyer':
      return '/buyer/settings?tab=support';
    default:
      return '/broker/settings?tab=support';
  }
}

export function loginPathWithNext(nextPath: string): string {
  const next = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
  return `/login?next=${encodeURIComponent(next)}`;
}