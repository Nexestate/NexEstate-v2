import { normalizeTenantEmail } from './tenantIsolation';

export type TenantPortalIdentityFailure =
  | 'no_session'
  | 'unverified_email'
  | 'email_mismatch'
  | 'rpc_unavailable';

export type TenantPortalIdentityResult =
  | { ok: true; email: string; userId: string }
  | { ok: false; reason: TenantPortalIdentityFailure };

/**
 * Portal identity requires a confirmed auth email that matches the profile email.
 * tenants.email alone is not sufficient.
 */
export function evaluateTenantPortalIdentity(input: {
  sessionUserId?: string | null;
  sessionEmail?: string | null;
  emailConfirmedAt?: string | null;
  profileEmail?: string | null;
}): TenantPortalIdentityResult {
  if (!input.sessionUserId) return { ok: false, reason: 'no_session' };
  const sessionEmail = normalizeTenantEmail(input.sessionEmail);
  if (!sessionEmail) return { ok: false, reason: 'no_session' };
  if (!input.emailConfirmedAt) return { ok: false, reason: 'unverified_email' };
  const profileEmail = normalizeTenantEmail(input.profileEmail);
  if (profileEmail && profileEmail !== sessionEmail) {
    return { ok: false, reason: 'email_mismatch' };
  }
  return { ok: true, email: sessionEmail, userId: input.sessionUserId };
}

export function tenantPortalIdentityMessageHe(reason: TenantPortalIdentityFailure): string {
  switch (reason) {
    case 'unverified_email':
      return 'יש לאמת את כתובת האימייל של החשבון לפני כניסה לפורטל השוכר.';
    case 'email_mismatch':
      return 'כתובת האימייל בפרופיל אינה תואמת לחשבון המאומת. פנו למנהל הנכס.';
    case 'rpc_unavailable':
      return 'לא ניתן לאמת שיוך שוכר כרגע. הנתונים לא יוצגו עד שהאימות יושלם.';
    default:
      return 'יש להתחבר עם חשבון מאומת כדי לצפות בפורטל השוכר.';
  }
}

export function leasePortalStatus(endDate: string | null | undefined, now = new Date()): 'active' | 'ended' {
  if (!endDate) return 'active';
  const end = Date.parse(endDate);
  if (!Number.isFinite(end)) return 'active';
  return end < now.getTime() ? 'ended' : 'active';
}
