import { DEMO_ADMIN_STATS, DEMO_ADMIN_USERS, DEMO_ROLE_DISTRIBUTION } from '../../data/demoData';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export interface DailyActivity {
  /** YYYY-MM-DD (local) */
  date: string;
  users: number;
  properties: number;
}

export interface AdminDashboardStats {
  totalUsers: number;
  totalProperties: number;
  newUsersToday: number;
  newPropertiesToday: number;
  activeShares: number;
  /** null when the support table is unavailable to this session */
  openSupportTickets: number | null;
  weeklyActivity: DailyActivity[];
}

export interface RoleDistributionItem {
  key: string;
  label: string;
  color: string;
  count: number;
}

const ROLE_META: Record<string, { label: string; color: string }> = {
  broker: { label: 'מתווכים', color: '#3b82f6' },
  developer: { label: 'קבלנים/יזמים', color: '#f59e0b' },
  manager: { label: 'חברות ניהול', color: '#10b981' },
  owner: { label: 'בעלי נכסים', color: '#8b5cf6' },
  investor: { label: 'משקיעים', color: '#ec4899' },
  buyer: { label: 'קונים', color: '#64748b' },
  partner: { label: 'שותפים', color: '#14b8a6' },
  receiver: { label: 'כונסים', color: '#a855f7' },
  admin: { label: 'אדמין', color: '#06b6d4' },
  superadmin: { label: 'סופר אדמין', color: '#ef4444' },
};

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildWeeklyActivity(
  profiles: { created_at?: string | null }[],
  properties: { created_at?: string | null }[],
  now = new Date(),
): DailyActivity[] {
  const days: DailyActivity[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ date: localDateKey(d), users: 0, properties: 0 });
  }
  const index = new Map(days.map((d, i) => [d.date, i]));
  for (const p of profiles) {
    if (!p.created_at) continue;
    const i = index.get(localDateKey(new Date(p.created_at)));
    if (i !== undefined) days[i].users += 1;
  }
  for (const p of properties) {
    if (!p.created_at) continue;
    const i = index.get(localDateKey(new Date(p.created_at)));
    if (i !== undefined) days[i].properties += 1;
  }
  return days;
}

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats> {
  if (isDemoMode()) {
    return {
      totalUsers: DEMO_ADMIN_STATS.totalUsers,
      totalProperties: DEMO_ADMIN_STATS.totalProperties,
      newUsersToday: DEMO_ADMIN_STATS.newUsersToday,
      newPropertiesToday: DEMO_ADMIN_STATS.newPropertiesToday,
      activeShares: 3,
      openSupportTickets: 2,
      weeklyActivity: buildWeeklyActivity([], []),
    };
  }

  const client = requireSupabase();
  const todayKey = localDateKey(new Date());

  const [profilesRes, propertiesRes, sharesRes, supportRes] = await Promise.all([
    client.from('profiles').select('id, created_at'),
    client.from('properties').select('id, created_at'),
    client.from('property_shares').select('id', { count: 'exact', head: true }),
    client.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open'),
  ]);

  throwIfError(profilesRes.error);
  throwIfError(propertiesRes.error);

  const profiles = profilesRes.data ?? [];
  const properties = propertiesRes.data ?? [];
  const isToday = (iso?: string | null) => Boolean(iso) && localDateKey(new Date(iso!)) === todayKey;

  return {
    totalUsers: profiles.length,
    totalProperties: properties.length,
    newUsersToday: profiles.filter((p) => isToday(p.created_at)).length,
    newPropertiesToday: properties.filter((p) => isToday(p.created_at)).length,
    activeShares: sharesRes.error ? 0 : (sharesRes.count ?? 0),
    openSupportTickets: supportRes.error ? null : (supportRes.count ?? 0),
    weeklyActivity: buildWeeklyActivity(profiles, properties),
  };
}

export function roleLabel(role: string): string {
  return ROLE_META[role]?.label ?? role;
}

export async function fetchRoleDistribution(): Promise<RoleDistributionItem[]> {
  if (isDemoMode()) return DEMO_ROLE_DISTRIBUTION;

  const client = requireSupabase();
  const { data, error } = await client.from('profiles').select('role');
  throwIfError(error);

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const role = row.role as string;
    counts.set(role, (counts.get(role) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: ROLE_META[key]?.label ?? key,
      color: ROLE_META[key]?.color ?? '#64748b',
      count,
    }))
    .sort((a, b) => b.count - a.count);
}

export async function fetchRecentUsers(limit = 4) {
  if (isDemoMode()) return DEMO_ADMIN_USERS.slice(0, limit);

  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('id, full_name, email, role, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  throwIfError(error);
  return data ?? [];
}
