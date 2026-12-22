import { AlertTriangle, Building2, Headphones, Home, Share2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatCard } from '../../components/dashboard/StatCard';
import { KpiSection } from '../../components/dashboard/KpiSection';
import { ForwardLinkText } from '../../components/ui/ForwardLinkText';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  fetchAdminDashboardStats,
  fetchRecentUsers,
  fetchRoleDistribution,
  roleLabel,
} from '../../lib/services';
import type { AdminDashboardStats, RoleDistributionItem } from '../../lib/services/adminStatsService';
import { readAdminTechLog } from '../../lib/adminTechLog';

const WEEKDAY = new Intl.DateTimeFormat('he-IL', { weekday: 'short' });

type RecentUser = { id: string; full_name: string | null; email: string; role: string };

export function AdminHome() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [roleDistribution, setRoleDistribution] = useState<RoleDistributionItem[]>([]);
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    Promise.all([fetchAdminDashboardStats(), fetchRoleDistribution(), fetchRecentUsers(5)])
      .then(([s, roles, users]) => {
        setStats(s);
        setRoleDistribution(roles);
        setRecentUsers(users as RecentUser[]);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-20" role="status" aria-label="טוען נתונים">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (failed || !stats) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={AlertTriangle}
          title="לא הצלחנו לטעון את נתוני הפלטפורמה"
          description="ייתכן שיש בעיית תקשורת זמנית. נסו שוב בעוד רגע."
        />
        <div className="flex justify-center">
          <Button variant="outline" onClick={load}>
            נסו שוב
          </Button>
        </div>
      </div>
    );
  }

  const maxRoleCount = Math.max(...roleDistribution.map((r) => r.count), 1);
  const maxDaily = Math.max(...stats.weeklyActivity.map((d) => d.users + d.properties), 1);
  const weekUsers = stats.weeklyActivity.reduce((n, d) => n + d.users, 0);
  const weekProperties = stats.weeklyActivity.reduce((n, d) => n + d.properties, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">לוח בקרה</h2>
        <p className="text-sm text-muted-foreground">סקירה כללית של הפלטפורמה</p>
      </div>

      <KpiSection gridClassName="grid-cols-2 lg:grid-cols-3">
        <StatCard label='סה"כ משתמשים' value={stats.totalUsers} icon={Users} color="#3b82f6" to="/admin/users" />
        <StatCard label='סה"כ נכסים' value={stats.totalProperties} icon={Building2} color="#10b981" to="/admin/properties" />
        <StatCard label="שיתופי נכסים" value={stats.activeShares} icon={Share2} color="#8b5cf6" to="/admin/shares" />
        <StatCard label="משתמשים חדשים היום" value={stats.newUsersToday} icon={Users} color="#f59e0b" to="/admin/users" />
        <StatCard label="נכסים חדשים היום" value={stats.newPropertiesToday} icon={Home} color="#f59e0b" to="/admin/properties" />
        <StatCard
          label="פניות פתוחות"
          value={stats.openSupportTickets ?? '—'}
          icon={Headphones}
          color="#ef4444"
          to="/admin/support"
        />
      </KpiSection>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">פעילות ב-7 הימים האחרונים</CardTitle>
            <p className="text-sm text-muted-foreground">
              {weekUsers} משתמשים חדשים · {weekProperties} נכסים חדשים
            </p>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" />
                משתמשים
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success" />
                נכסים
              </span>
            </div>
            <div className="flex h-28 items-end justify-between gap-2" role="img" aria-label="גרף פעילות שבועית">
              {stats.weeklyActivity.map((day) => {
                const total = day.users + day.properties;
                return (
                  <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{total || ''}</span>
                    <div
                      className="flex w-full flex-col justify-end overflow-hidden rounded-t"
                      style={{ height: `${(total / maxDaily) * 100}%`, minHeight: 2 }}
                      title={`${day.users} משתמשים · ${day.properties} נכסים`}
                    >
                      <div className="w-full bg-success/80" style={{ flexGrow: day.properties }} />
                      <div className="w-full bg-primary/80" style={{ flexGrow: day.users }} />
                      {total === 0 ? <div className="h-0.5 w-full bg-muted" /> : null}
                    </div>
                    <span className="text-xs text-muted-foreground">{WEEKDAY.format(new Date(`${day.date}T12:00:00`))}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">התפלגות לפי תפקיד</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {roleDistribution.length === 0 ? (
              <p className="text-sm text-muted-foreground">אין משתמשים רשומים.</p>
            ) : (
              roleDistribution.map((role) => (
                <div key={role.key} className="flex items-center gap-3">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: role.color }} />
                  <span className="flex-1 text-sm">{role.label}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(role.count / maxRoleCount) * 100}%`, backgroundColor: role.color }}
                      />
                    </div>
                    <span className="w-8 text-end text-sm font-medium tabular-nums">{role.count}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">משתמשים אחרונים</CardTitle>
          <Link to="/admin/users" className="text-sm text-primary hover:underline">
            <ForwardLinkText>הכל</ForwardLinkText>
          </Link>
        </CardHeader>
        <CardContent>
          {recentUsers.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין משתמשים רשומים.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {recentUsers.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{u.full_name || u.email}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs text-primary">
                    {roleLabel(u.role)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">ניטור טכני מקומי</CardTitle>
        </CardHeader>
        <CardContent>
          {readAdminTechLog().length === 0 ? (
            <p className="text-sm text-muted-foreground">אין אירועי תקלה בסשן הנוכחי.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {readAdminTechLog().slice(0, 8).map((row) => (
                <li key={`${row.at}-${row.code}`} className="flex justify-between gap-3">
                  <span className="font-medium">{row.code}</span>
                  <span className="truncate text-muted-foreground">{row.route}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-meta mt-3 text-xs">
            נשמרים קוד אירוע ונתיב בלבד, בסשן הדפדפן של המנהל. אין תוכן רגיש ואין שירות חיצוני.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
