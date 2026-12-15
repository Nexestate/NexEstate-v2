import type { Profile, UserRole } from '../types';

/** Default in-app support destination by role (existing settings / admin inbox). */
export function supportPathForRole(role: UserRole | undefined | null): string {
  switch (role) {
    case 'admin':
    case 'superadmin':
      return '/admin/support';
    case 'buyer':
      return '/buyer/settings?tab=support';
    default:
      return '/broker/settings?tab=support';
  }
}

/** Where anonymous or signed-in users should land for “support” intents (no duplicate systems). */
export function resolvePublicSupportPath(user: Profile | null | undefined): string {
  if (!user) return '/help#personal-support';
  return supportPathForRole(user.role);
}

export function loginPathWithNext(nextPath: string): string {
  const next = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
  return `/login?next=${encodeURIComponent(next)}`;
}

/** Anonymous CTA that preserves the intended authenticated support destination after login. */
export function anonymousPersonalSupportLoginPath(preferredRole: UserRole = 'broker'): string {
  return loginPathWithNext(supportPathForRole(preferredRole));
}
