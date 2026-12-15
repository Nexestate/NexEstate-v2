import { isDemoMode, requireSupabase, ServiceError, throwIfError } from './serviceHelpers';

export type AgencyMemberRole = 'admin' | 'agent';
export type AgencyMemberStatus = 'invited' | 'active' | 'declined' | 'left';

export type AgencyMember = {
  brokerUserId: string;
  displayName: string;
  brokerSlug: string | null;
  role: AgencyMemberRole;
  status: AgencyMemberStatus;
  displayOnProfile: boolean;
  invitedAt: string;
};

export type MyAgencyMembership = {
  agencyProfileId: string;
  agencyName: string;
  agencySlug: string;
  agencyIsPublished: boolean;
  role: AgencyMemberRole;
  status: 'invited' | 'active';
  displayOnProfile: boolean;
  invitedAt: string;
  invitedByName: string | null;
  invitedBySlug: string | null;
};

export type PublicAgencyBroker = {
  brokerUserId: string;
  slug: string;
  displayName: string;
  headline: string | null;
  avatarStoragePath: string | null;
};

export const AGENCY_ROLE_LABELS: Record<AgencyMemberRole, string> = {
  admin: 'מנהל/ת משרד',
  agent: 'מתווך/ת',
};

export const AGENCY_STATUS_LABELS: Record<AgencyMemberStatus, string> = {
  invited: 'ממתין לאישור',
  active: 'פעיל',
  declined: 'ההזמנה נדחתה',
  left: 'עזב/ה',
};

const ERROR_MESSAGES: Record<string, string> = {
  not_allowed: 'אין הרשאה לפעולה זו.',
  broker_not_found: 'לא נמצא מתווך עם פרופיל ציבורי מפורסם בכתובת זו.',
  already_member: 'המתווך כבר חבר במשרד או שהוזמן.',
  invalid_role: 'תפקיד לא תקין.',
  rate_limited: 'יותר מדי הזמנות ממתינות. בטלו הזמנות ישנות ונסו שוב.',
  daily_invite_limit: 'הגעתם למכסת ההזמנות היומית (25). נסו שוב מחר.',
  recently_declined: 'ההזמנה נדחתה ב-30 הימים האחרונים. אפשר להזמין שוב לאחר מכן.',
  invite_not_found: 'ההזמנה אינה זמינה עוד.',
  membership_not_found: 'החברות במשרד אינה זמינה עוד.',
};

function rpcError(error: { message: string; code?: string } | null): void {
  if (!error) return;
  const key = Object.keys(ERROR_MESSAGES).find((k) => error.message.includes(k));
  if (key) throw new ServiceError(ERROR_MESSAGES[key], 'VALIDATION');
  throwIfError(error);
}

export async function fetchAgencyMembers(agencyProfileId: string): Promise<AgencyMember[]> {
  if (isDemoMode()) return [];
  const { data, error } = await requireSupabase().rpc('agency_members_for_manager', {
    p_agency_profile_id: agencyProfileId,
  });
  rpcError(error);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    brokerUserId: r.broker_user_id as string,
    displayName: (r.display_name as string | null) ?? '—',
    brokerSlug: (r.broker_slug as string | null) ?? null,
    role: r.role as AgencyMemberRole,
    status: r.status as AgencyMemberStatus,
    displayOnProfile: Boolean(r.display_on_profile),
    invitedAt: r.invited_at as string,
  }));
}

export async function inviteAgencyMember(
  agencyProfileId: string,
  brokerSlug: string,
  role: AgencyMemberRole,
): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('invite_agency_member', {
    p_agency_profile_id: agencyProfileId,
    p_broker_slug: brokerSlug
      .trim()
      .replace(/^.*\/agent\//, '')
      .replace(/[/?#].*$/, ''),
    p_role: role,
  });
  rpcError(error);
}

export async function removeAgencyMember(agencyProfileId: string, brokerUserId: string): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('remove_agency_member', {
    p_agency_profile_id: agencyProfileId,
    p_broker_user_id: brokerUserId,
  });
  rpcError(error);
}

export async function setAgencyMemberRole(
  agencyProfileId: string,
  brokerUserId: string,
  role: AgencyMemberRole,
): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('set_agency_member_role', {
    p_agency_profile_id: agencyProfileId,
    p_broker_user_id: brokerUserId,
    p_role: role,
  });
  rpcError(error);
}

export async function fetchMyAgencyMemberships(): Promise<MyAgencyMembership[]> {
  if (isDemoMode()) return [];
  const { data, error } = await requireSupabase().rpc('my_agency_memberships');
  rpcError(error);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    agencyProfileId: r.agency_profile_id as string,
    agencyName: r.agency_name as string,
    agencySlug: r.agency_slug as string,
    agencyIsPublished: Boolean(r.agency_is_published),
    role: r.role as AgencyMemberRole,
    status: r.status as 'invited' | 'active',
    displayOnProfile: Boolean(r.display_on_profile),
    invitedAt: r.invited_at as string,
    invitedByName: (r.invited_by_name as string | null) ?? null,
    invitedBySlug: (r.invited_by_slug as string | null) ?? null,
  }));
}

export async function respondAgencyInvite(
  agencyProfileId: string,
  accept: boolean,
  displayOnProfile: boolean,
): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('respond_agency_invite', {
    p_agency_profile_id: agencyProfileId,
    p_accept: accept,
    p_display_on_profile: displayOnProfile,
  });
  rpcError(error);
}

export async function setMyAgencyDisplay(agencyProfileId: string, display: boolean): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('set_my_agency_display', {
    p_agency_profile_id: agencyProfileId,
    p_display: display,
  });
  rpcError(error);
}

export async function leaveAgency(agencyProfileId: string): Promise<void> {
  if (isDemoMode()) throw new ServiceError('דמו', 'DEMO');
  const { error } = await requireSupabase().rpc('leave_agency', { p_agency_profile_id: agencyProfileId });
  rpcError(error);
}

export async function fetchPublicAgencyBrokers(agencyProfileId: string): Promise<PublicAgencyBroker[]> {
  if (isDemoMode()) return [];
  const { data, error } = await requireSupabase()
    .from('public_agency_brokers')
    .select('broker_user_id, broker_slug, broker_display_name, broker_headline, avatar_storage_path, sort_order')
    .eq('agency_profile_id', agencyProfileId)
    .order('sort_order', { ascending: true });
  if (error) return [];
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    brokerUserId: r.broker_user_id as string,
    slug: r.broker_slug as string,
    displayName: (r.broker_display_name as string | null) ?? (r.broker_slug as string),
    headline: (r.broker_headline as string | null) ?? null,
    avatarStoragePath: (r.avatar_storage_path as string | null) ?? null,
  }));
}

export async function fetchMyAgencyColleagueIds(): Promise<string[]> {
  if (isDemoMode()) return [];
  const { data, error } = await requireSupabase().rpc('my_agency_colleague_ids');
  if (error) return [];
  return ((data ?? []) as string[]).filter(Boolean);
}
