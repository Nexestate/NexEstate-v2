import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { FilterBar } from '../../components/ui/FilterBar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageLoader } from '../../components/ui/PageLoader';
import { Modal } from '../../components/ui/Modal';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS } from '../../lib/roles';
import { ServiceError } from '../../lib/services/serviceHelpers';
import {
  adminActionFlashMessage,
  adminAuditActionLabel,
  adminAuditResultLabel,
  assignAdminUserRole,
  BAN_DURATION_OPTIONS,
  computeBanUntilResult,
  fetchAdminActionAudit,
  fetchAdminManagedUsers,
  fetchAdminRoleChangeImpact,
  fetchIsOwnerPrincipal,
  formatBanUntilLabel,
  isBanShortening,
  isPrivilegedAdminRole,
  OWNER_ASSIGNABLE_ROLES,
  REGULAR_ASSIGNABLE_ROLES,
  revokeAdminUserSessions,
  setAdminUserBan,
  type AdminActionAuditRow,
  type AdminProfileRow,
  type AdminRoleChangeImpact,
  type BanDurationPreset,
} from '../../lib/services/adminUsersService';
import type { UserRole } from '../../types';

type AccountFilter = 'all' | 'active' | 'banned';
type Flash = { tone: 'success' | 'error' | 'warning'; text: string };
type PendingConfirm = 'ban' | 'unban' | 'revoke' | null;

const WARNING_BANNER =
  'flex items-start gap-2 rounded-xl border border-amber-500/70 bg-amber-500/15 p-3 text-sm text-foreground dark:border-amber-400/80 dark:bg-amber-950/50 dark:text-amber-50';

function formatDate(value?: string | null): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('he-IL', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return '—';
  }
}

function accountStatus(u: AdminProfileRow): { label: string; variant: 'success' | 'destructive' | 'warning' } {
  if (u.is_banned) return { label: 'חסום', variant: 'destructive' };
  if (!u.email_confirmed_at && u.email_confirmed_at !== undefined) {
    return { label: 'ממתין לאימות', variant: 'warning' };
  }
  return { label: 'פעיל', variant: 'success' };
}

export function AdminUsersPage() {
  const { user, refreshProfile } = useAuth();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [rows, setRows] = useState<AdminProfileRow[]>([]);
  const [audit, setAudit] = useState<AdminActionAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AdminProfileRow | null>(null);
  const [nextRole, setNextRole] = useState<UserRole>('buyer');
  const [reason, setReason] = useState('');
  const [banPreset, setBanPreset] = useState<BanDurationPreset>('7');
  const [customBanDays, setCustomBanDays] = useState('7');
  const [impact, setImpact] = useState<AdminRoleChangeImpact | null>(null);
  const [ackImpact, setAckImpact] = useState(false);
  const [ackShorten, setAckShorten] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [confirmRole, setConfirmRole] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  /** Locked ISO shown + applied on ban confirm (prevents drift between preview and submit). */
  const [lockedBanUntil, setLockedBanUntil] = useState<string | null>(null);
  const [actorIsOwner, setActorIsOwner] = useState(false);
  /** Fail-closed: when owner gate cannot be verified, block sensitive actions. */
  const [ownerGateFailed, setOwnerGateFailed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const clearPendingApprovals = useCallback(() => {
    setConfirmRole(false);
    setPendingConfirm(null);
    setLockedBanUntil(null);
    setAckShorten(false);
  }, []);

  const resetBanForm = useCallback(() => {
    setBanPreset('7');
    setCustomBanDays('7');
    setAckShorten(false);
    setLockedBanUntil(null);
    setPendingConfirm((prev) => (prev === 'ban' || prev === 'unban' ? null : prev));
  }, []);

  const resolveUserLabel = useCallback(
    (id: string | null | undefined) => {
      if (!id) return 'מערכת';
      if (user?.id === id) return 'את/ה';
      const match = rows.find((r) => r.id === id);
      if (match) return match.full_name || match.email;
      return 'משתמש במערכת';
    },
    [rows, user?.id],
  );

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    setError('');
    try {
      const [users, actions] = await Promise.all([
        fetchAdminManagedUsers(),
        fetchAdminActionAudit(30).catch(() => [] as AdminActionAuditRow[]),
      ]);
      setRows(users);
      setAudit(actions);

      try {
        const owner = await fetchIsOwnerPrincipal();
        setActorIsOwner(owner);
        setOwnerGateFailed(false);
      } catch (ownerErr) {
        setActorIsOwner(false);
        setOwnerGateFailed(true);
        if (!opts?.quiet) {
          setFlash({
            tone: 'error',
            text:
              ownerErr instanceof ServiceError
                ? ownerErr.message
                : 'בדיקת בעלים ראשי נכשלה. פעולות רגישות חסומות.',
          });
        }
      }
    } catch (err) {
      setError(err instanceof ServiceError ? err.message : 'לא הצלחנו לטעון משתמשים');
      if (!opts?.quiet) setRows([]);
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selected) {
      setImpact(null);
      setAckImpact(false);
      clearPendingApprovals();
      setReason('');
      setBanPreset('7');
      setCustomBanDays('7');
      return;
    }
    const assignable = actorIsOwner ? OWNER_ASSIGNABLE_ROLES : REGULAR_ASSIGNABLE_ROLES;
    const fallback = assignable.includes(selected.role) ? selected.role : 'buyer';
    setNextRole(selected.role === 'superadmin' ? 'admin' : fallback);
    setFlash(null);
    clearPendingApprovals();
    setBanPreset(selected.is_banned ? '365' : '7');
    fetchAdminRoleChangeImpact(selected.id)
      .then(setImpact)
      .catch(() => setImpact(null));
  }, [selected, actorIsOwner, clearPendingApprovals]);

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    return rows.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (accountFilter === 'banned' && !u.is_banned) return false;
      if (accountFilter === 'active' && u.is_banned) return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
      );
    });
  }, [rows, debounced, roleFilter, accountFilter]);

  const liveBanProposal = useMemo(
    () => computeBanUntilResult(banPreset, customBanDays),
    [banPreset, customBanDays],
  );

  const displayedBanUntil =
    pendingConfirm === 'ban' && lockedBanUntil ? lockedBanUntil : liveBanProposal.ok ? liveBanProposal.iso : null;

  const shortening =
    Boolean(selected?.is_banned) &&
    Boolean(displayedBanUntil) &&
    isBanShortening(selected?.banned_until, displayedBanUntil);

  const isSelf = selected?.id === user?.id;
  const selectedIsOwner = Boolean(selected?.is_owner_principal);
  const selectedIsPrivileged = isPrivilegedAdminRole(selected?.role);
  const assignableRoles = actorIsOwner ? OWNER_ASSIGNABLE_ROLES : REGULAR_ASSIGNABLE_ROLES;
  const sensitiveBlocked = ownerGateFailed;
  const canManageSelected =
    !sensitiveBlocked &&
    !isSelf &&
    !selectedIsOwner &&
    (actorIsOwner || !selectedIsPrivileged);
  const roleNeedsOwner = isPrivilegedAdminRole(nextRole) || selectedIsPrivileged;
  const roleActionBlocked =
    sensitiveBlocked || !canManageSelected || (roleNeedsOwner && !actorIsOwner);
  const banActionBlocked =
    sensitiveBlocked || !canManageSelected || (selectedIsPrivileged && !actorIsOwner);
  const revokeActionBlocked = banActionBlocked;

  async function runAction(key: string, fn: () => Promise<void>) {
    if (busy || ownerGateFailed) return;
    setBusy(key);
    setFlash(null);
    try {
      await fn();
      await load({ quiet: true });
      await refreshProfile();
      if (selected) {
        const refreshed = (await fetchAdminManagedUsers()).find((r) => r.id === selected.id);
        setSelected(refreshed ?? null);
      }
    } catch (err) {
      setFlash({
        tone: 'error',
        text: err instanceof ServiceError ? err.message : 'לא הצלחנו להשלים את הפעולה. ניתן לנסות שוב.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function onAssignRole() {
    if (!selected || roleActionBlocked) return;
    if (!confirmRole) {
      setConfirmRole(true);
      setPendingConfirm(null);
      setLockedBanUntil(null);
      return;
    }
    await runAction('role', async () => {
      const result = await assignAdminUserRole({
        targetId: selected.id,
        role: nextRole,
        reason,
        acknowledgeImpact: ackImpact || !(impact?.significant),
      });
      setFlash(adminActionFlashMessage(result, 'role'));
      clearPendingApprovals();
      setReason('');
      setAckImpact(false);
      setConfirmRole(false);
    });
  }

  async function onApplyBan() {
    if (!selected || banActionBlocked) return;

    if (pendingConfirm !== 'ban') {
      const computed = computeBanUntilResult(banPreset, customBanDays);
      if (!computed.ok) {
        setFlash({ tone: 'error', text: computed.error });
        return;
      }
      setLockedBanUntil(computed.iso);
      setPendingConfirm('ban');
      setConfirmRole(false);
      setAckShorten(false);
      return;
    }

    if (!lockedBanUntil) {
      setFlash({ tone: 'error', text: 'תאריך החסימה לא ננעל. בחרו מחדש את משך החסימה.' });
      clearPendingApprovals();
      return;
    }

    if (selected.is_banned && isBanShortening(selected.banned_until, lockedBanUntil) && !ackShorten) {
      setFlash({
        tone: 'warning',
        text: 'פעולה זו תקצר את החסימה הקיימת. יש לאשר במפורש את קיצור החסימה לפני המשך.',
      });
      return;
    }

    const until = lockedBanUntil;
    await runAction('ban', async () => {
      // Direct banned_until write — never Unban first (no access window).
      const result = await setAdminUserBan({
        targetId: selected.id,
        bannedUntil: until,
        reason,
      });
      setFlash(adminActionFlashMessage(result, 'ban'));
      clearPendingApprovals();
      resetBanForm();
      setReason('');
    });
  }

  async function onUnban() {
    if (!selected || banActionBlocked) return;
    if (pendingConfirm !== 'unban') {
      setPendingConfirm('unban');
      setConfirmRole(false);
      setLockedBanUntil(null);
      return;
    }
    await runAction('unban', async () => {
      const result = await setAdminUserBan({
        targetId: selected.id,
        bannedUntil: null,
        reason,
      });
      setFlash(adminActionFlashMessage(result, 'unban'));
      clearPendingApprovals();
      resetBanForm();
      setReason('');
    });
  }

  async function onRevokeSessions() {
    if (!selected || revokeActionBlocked) return;
    if (pendingConfirm !== 'revoke') {
      setPendingConfirm('revoke');
      setConfirmRole(false);
      setLockedBanUntil(null);
      return;
    }
    await runAction('revoke', async () => {
      const result = await revokeAdminUserSessions({
        targetId: selected.id,
        reason,
      });
      setFlash(adminActionFlashMessage(result, 'revoke'));
      clearPendingApprovals();
      setReason('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ניהול משתמשים"
        description={loading ? 'טוען...' : `${filtered.length} מתוך ${rows.length} משתמשים`}
      />

      <FilterBar search={search} onSearchChange={setSearch} placeholder="חיפוש לפי שם או מייל...">
        <select
          className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="סינון לפי תפקיד"
        >
          <option value="all">כל התפקידים</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value as AccountFilter)}
          aria-label="סינון לפי מצב חשבון"
        >
          <option value="all">כל המצבים</option>
          <option value="active">פעילים</option>
          <option value="banned">חסומים</option>
        </select>
      </FilterBar>

      {ownerGateFailed ? (
        <div className={WARNING_BANNER} role="alert">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
          <div>
            <div className="font-medium">בדיקת בעלים ראשי נכשלה</div>
            <p className="mt-1 text-sm opacity-90">
              פעולות רגישות חסומות עד לרענון מוצלח. ניתן לנסות שוב.
            </p>
            <Button className="mt-2" size="sm" variant="outline" onClick={() => load()}>
              נסה שוב
            </Button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <PageLoader />
      ) : error ? (
        <EmptyState
          icon={Users}
          title="שגיאה בטעינה"
          description={error}
          actionLabel="נסה שוב"
          onAction={() => load()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="לא נמצאו משתמשים"
          description={search || roleFilter !== 'all' ? 'נסו לשנות את הסינון' : 'אין רשומות profiles במערכת'}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead>שם</TableHead>
                <TableHead>אימייל</TableHead>
                <TableHead>תפקיד</TableHead>
                <TableHead>מצב חשבון</TableHead>
                <TableHead>הצטרפות</TableHead>
                <TableHead>כניסה אחרונה</TableHead>
                <TableHead>פעולות</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((u) => {
                const status = accountStatus(u);
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{u.full_name || '—'}</span>
                        {u.is_owner_principal ? (
                          <Badge variant="warning">בעלים ראשי</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[220px] break-all text-muted-foreground">
                      {u.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="primary">{ROLE_LABELS[u.role] ?? u.role}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={status.variant}>{status.label}</Badge>
                      {u.is_banned && u.banned_until ? (
                        <div className="mt-1 text-xs text-muted-foreground">
                          עד {formatBanUntilLabel(u.banned_until)}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>{formatDate(u.created_at)}</TableCell>
                    <TableCell>{formatDate(u.last_sign_in_at)}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={() => setSelected(u)}>
                        פרטים
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {audit.length > 0 ? (
        <section className="space-y-3 rounded-2xl border border-border p-4">
          <h2 className="text-sm font-semibold">היסטוריית פעולות אחרונות</h2>
          <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-muted-foreground">
            {audit.slice(0, 12).map((a) => (
              <li key={a.id} className="flex flex-wrap gap-x-2 gap-y-1 border-b border-border/60 pb-2 last:border-0">
                <span>{formatDate(a.created_at)}</span>
                <Badge variant={a.result === 'success' ? 'success' : 'warning'}>
                  {adminAuditActionLabel(a.action_type)}
                </Badge>
                <span>{adminAuditResultLabel(a.result)}</span>
                <span>
                  · ביצוע: {resolveUserLabel(a.actor_id)} → יעד: {resolveUserLabel(a.target_id)}
                </span>
                {a.reason ? <span>· סיבה: {a.reason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Link to="/admin/shares">
          <Button variant="outline">שיתופי נכסים</Button>
        </Link>
        <Link to="/admin/support">
          <Button variant="outline">פניות תמיכה</Button>
        </Link>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.full_name || selected.email : 'פרטי משתמש'}
        size="lg"
      >
        {selected ? (
          <div className="space-y-5">
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <div className="text-muted-foreground">אימייל</div>
                <div className="break-all font-medium">{selected.email}</div>
              </div>
              <div>
                <div className="text-muted-foreground">תפקיד נוכחי</div>
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  <span>{ROLE_LABELS[selected.role] ?? selected.role}</span>
                  {selectedIsOwner ? <Badge variant="warning">בעלים ראשי</Badge> : null}
                  {!selectedIsOwner && selectedIsPrivileged ? (
                    <Badge variant="outline">מנהל מערכת</Badge>
                  ) : null}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">מצב</div>
                <div className="font-medium">{accountStatus(selected).label}</div>
              </div>
              <div>
                <div className="text-muted-foreground">חסימה עד</div>
                <div className="font-medium">
                  {selected.is_banned ? formatBanUntilLabel(selected.banned_until) : '—'}
                </div>
              </div>
            </div>

            {flash ? (
              <div
                className={
                  flash.tone === 'success'
                    ? 'rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-sm text-success'
                    : flash.tone === 'warning'
                      ? 'rounded-xl border border-amber-500/70 bg-amber-500/15 px-3 py-2 text-sm text-foreground dark:border-amber-400/80 dark:bg-amber-950/50 dark:text-amber-50'
                      : 'rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
                }
                role="status"
              >
                {flash.text}
              </div>
            ) : null}

            {ownerGateFailed ? (
              <div className={WARNING_BANNER}>
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                <span>פעולות רגישות חסומות — בדיקת בעלים ראשי נכשלה.</span>
              </div>
            ) : isSelf ? (
              <div className={WARNING_BANNER}>
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                <span>לא ניתן לבצע פעולות ניהול על החשבון שלכם ממסך זה.</span>
              </div>
            ) : selectedIsOwner ? (
              <div className={WARNING_BANNER}>
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                <span>
                  חשבון הבעלים הראשי מוגן. שינוי בעלות מתבצע רק במסלול תפעולי מאושר.
                </span>
              </div>
            ) : !canManageSelected ? (
              <div className={WARNING_BANNER}>
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
                <span>ניהול מנהלים שמור לבעלים הראשי בלבד.</span>
              </div>
            ) : (
              <>
                <label className="block space-y-1 text-sm">
                  <span className="text-muted-foreground">סיבה (מומלץ)</span>
                  <textarea
                    className="min-h-20 w-full rounded-xl border border-border bg-background px-3 py-2"
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      clearPendingApprovals();
                    }}
                    placeholder="סיבת השינוי / החסימה / ניתוק הסשנים"
                  />
                </label>

                <section className="space-y-3 rounded-xl border border-border p-3">
                  <h3 className="text-sm font-semibold">שינוי תפקיד</h3>
                  {!actorIsOwner ? (
                    <p className="text-xs text-muted-foreground">
                      הענקת או הסרת תפקיד מנהל זמינה לבעלים הראשי בלבד.
                    </p>
                  ) : null}
                  {impact?.significant ? (
                    <div className="rounded-lg border border-amber-500/70 bg-amber-500/15 p-2 text-xs text-foreground dark:border-amber-400/80 dark:bg-amber-950/50 dark:text-amber-50">
                      למשתמש יש נתונים עסקיים קשורים (נכסים {impact.properties}, חוזים{' '}
                      {impact.leases}, לקוחות {impact.clients}). שינוי לתפקיד עם גישה מוגבלת עלול
                      לחסום גישה — הנתונים עצמם לא יימחקו ולא יועברו.
                      <label className="mt-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ackImpact}
                          onChange={(e) => {
                            setAckImpact(e.target.checked);
                            clearPendingApprovals();
                          }}
                        />
                        אני מבין/ה ומאשר/ת את ההשפעה
                      </label>
                    </div>
                  ) : null}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select
                      className="min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-sm"
                      value={nextRole}
                      onChange={(e) => {
                        setNextRole(e.target.value as UserRole);
                        clearPendingApprovals();
                      }}
                      disabled={roleActionBlocked}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <Button
                      disabled={Boolean(busy) || roleActionBlocked || nextRole === selected.role}
                      onClick={onAssignRole}
                    >
                      {busy === 'role'
                        ? 'מעדכן...'
                        : confirmRole
                          ? `אשר: ${ROLE_LABELS[selected.role]} → ${ROLE_LABELS[nextRole]}`
                          : 'עדכן תפקיד'}
                    </Button>
                  </div>
                  {confirmRole ? (
                    <p className="text-xs text-muted-foreground">
                      לחצו שוב לאישור השינוי מ־{ROLE_LABELS[selected.role]} ל־{ROLE_LABELS[nextRole]}.
                    </p>
                  ) : null}
                </section>

                <section className="space-y-3 rounded-xl border border-border p-3">
                  <h3 className="text-sm font-semibold">חסימה וסשנים</h3>
                  {banActionBlocked ? (
                    <p className="text-xs text-muted-foreground">
                      חסימת מנהלים וניתוק סשנים של מנהלים שמורים לבעלים הראשי.
                    </p>
                  ) : (
                    <>
                      <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                        <div className="font-medium">
                          מצב חסימה נוכחי:{' '}
                          {selected.is_banned ? (
                            <Badge variant="destructive">חסום</Badge>
                          ) : (
                            <Badge variant="success">לא חסום</Badge>
                          )}
                        </div>
                        {selected.is_banned ? (
                          <p className="mt-2 text-muted-foreground">
                            סיום חסימה:{' '}
                            <span className="font-medium text-foreground">
                              {formatBanUntilLabel(selected.banned_until)}
                            </span>
                          </p>
                        ) : (
                          <p className="mt-2 text-muted-foreground">המשתמש פעיל כרגע.</p>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <label className="flex-1 text-sm">
                          <span className="text-muted-foreground">משך חסימה</span>
                          <select
                            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                            value={banPreset}
                            onChange={(e) => {
                              setBanPreset(e.target.value as BanDurationPreset);
                              clearPendingApprovals();
                            }}
                          >
                            {BAN_DURATION_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {banPreset === 'custom' ? (
                          <label className="text-sm sm:w-36">
                            <span className="text-muted-foreground">ימים</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                              value={customBanDays}
                              onChange={(e) => {
                                setCustomBanDays(e.target.value);
                                clearPendingApprovals();
                              }}
                            />
                          </label>
                        ) : null}
                      </div>

                      {!liveBanProposal.ok && pendingConfirm !== 'ban' ? (
                        <p className="text-xs text-destructive">{liveBanProposal.error}</p>
                      ) : null}

                      <div className="rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs text-foreground dark:border-amber-400/70 dark:bg-amber-950/40 dark:text-amber-50">
                        תאריך סיום {pendingConfirm === 'ban' ? 'שננעל לאישור' : 'מוצע'}:{' '}
                        <span className="font-semibold">
                          {displayedBanUntil ? formatBanUntilLabel(displayedBanUntil) : '—'}
                        </span>
                        {selected.is_banned ? (
                          <span className="mt-1 block text-muted-foreground dark:text-amber-100/80">
                            העדכון נכתב ישירות למועד סיום החסימה, ללא הסרת חסימה ביניים — אין חלון גישה.
                          </span>
                        ) : null}
                      </div>

                      {shortening ? (
                        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-xs text-destructive">
                          <p className="font-semibold">אזהרה: קיצור חסימה קיימת</p>
                          <p className="mt-1">
                            התאריך החדש מוקדם יותר מסיום החסימה הנוכחית (
                            {formatBanUntilLabel(selected.banned_until)} →{' '}
                            {formatBanUntilLabel(displayedBanUntil)}).
                          </p>
                          <label className="mt-2 flex items-center gap-2 text-foreground">
                            <input
                              type="checkbox"
                              checked={ackShorten}
                              onChange={(e) => setAckShorten(e.target.checked)}
                            />
                            אני מאשר/ת במפורש לקצר את החסימה הקיימת
                          </label>
                        </div>
                      ) : null}

                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                        <Button
                          variant="destructive"
                          disabled={
                            Boolean(busy) ||
                            (pendingConfirm !== 'ban' && !liveBanProposal.ok) ||
                            (pendingConfirm === 'ban' && shortening && !ackShorten)
                          }
                          onClick={onApplyBan}
                        >
                          {busy === 'ban'
                            ? 'מעדכן חסימה...'
                            : pendingConfirm === 'ban'
                              ? shortening
                                ? 'אשר קיצור חסימה'
                                : selected.is_banned
                                  ? 'אשר הארכת / עדכון חסימה'
                                  : 'אשר חסימה'
                              : selected.is_banned
                                ? 'הארך / עדכן חסימה'
                                : 'חסום משתמש'}
                        </Button>
                        {selected.is_banned ? (
                          <Button
                            variant="outline"
                            disabled={Boolean(busy)}
                            onClick={onUnban}
                          >
                            {busy === 'unban'
                              ? 'מסיר חסימה...'
                              : pendingConfirm === 'unban'
                                ? 'אשר ביטול חסימה'
                                : 'בטל חסימה'}
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          disabled={Boolean(busy) || revokeActionBlocked}
                          onClick={onRevokeSessions}
                        >
                          {busy === 'revoke'
                            ? 'מנתק סשנים...'
                            : pendingConfirm === 'revoke'
                              ? 'אשר ניתוק כל הסשנים'
                              : 'נתק את כל הסשנים'}
                        </Button>
                      </div>

                      {pendingConfirm === 'ban' && lockedBanUntil ? (
                        <p className="text-xs text-muted-foreground">
                          לחצו שוב לאישור. החסימה תעודכן עד{' '}
                          <strong>{formatBanUntilLabel(lockedBanUntil)}</strong>
                          {selected.is_banned ? ' ללא Unban ביניים' : ''}.
                        </p>
                      ) : null}
                      {pendingConfirm === 'unban' ? (
                        <p className="text-xs text-muted-foreground">
                          לחצו שוב לאישור ביטול החסימה. המשתמש יוכל להתחבר מחדש בהתאם לתפקידו.
                        </p>
                      ) : null}
                      {pendingConfirm === 'revoke' ? (
                        <p className="text-xs text-muted-foreground">
                          לחצו שוב לאישור ניתוק כל הסשנים וה־refresh tokens של המשתמש.
                        </p>
                      ) : null}
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
