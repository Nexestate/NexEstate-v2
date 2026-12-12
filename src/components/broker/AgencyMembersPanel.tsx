import { UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import {
  AGENCY_ROLE_LABELS,
  AGENCY_STATUS_LABELS,
  fetchAgencyMembers,
  inviteAgencyMember,
  removeAgencyMember,
  setAgencyMemberRole,
  type AgencyMember,
  type AgencyMemberRole,
} from '../../lib/services/agencyMembershipService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardTitle } from '../ui/Card';
import { Input } from '../ui/Input';

const SELECT_CLASS = 'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

const STATUS_VARIANT = {
  invited: 'warning',
  active: 'success',
  declined: 'outline',
  left: 'outline',
} as const;

type Props = {
  agencyProfileId: string;
  agencyName: string;
  isOwner: boolean;
  isPublished: boolean;
};

export function AgencyMembersPanel({ agencyProfileId, agencyName, isOwner, isPublished }: Props) {
  const { toast } = useToast();
  const roleId = useId();
  const hintId = useId();
  const [members, setMembers] = useState<AgencyMember[] | null>(null);
  const [slug, setSlug] = useState('');
  const [role, setRole] = useState<AgencyMemberRole>('agent');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void fetchAgencyMembers(agencyProfileId)
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [agencyProfileId]);

  useEffect(load, [load]);

  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast({ title: success, variant: 'success' });
      load();
    } catch (e) {
      toast({
        title: 'הפעולה נכשלה',
        description: e instanceof Error ? e.message : '',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await inviteAgencyMember(agencyProfileId, slug, role);
      setSlug('');
    }, 'ההזמנה נוצרה. היא תופיע אצל המתווך/ת בהגדרות ‹ פרופיל שיווקי, וההצטרפות תתבצע רק לאחר אישור.');
  };

  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <Users className="h-5 w-5 text-primary" />
        צוות המשרד — {agencyName}
      </CardTitle>
      <CardContent className="mt-4 space-y-4">
        <p className="text-sm text-muted-foreground">
          חברות במשרד משפיעה רק על הצגת המתווך בעמוד המשרד ועל התאמת לקוחות לנכסים המפורסמים של המשרד. היא אינה נותנת
          גישה ללקוחות, ללידים, לנכסים המנוהלים או לכספים של מתווכים אחרים.
        </p>
        <form onSubmit={invite} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <Input
            label="כתובת הפרופיל הציבורי של המתווך"
            aria-describedby={hintId}
            placeholder="dana-cohen"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            required
            minLength={3}
            dir="ltr"
          />
          <div className="space-y-1.5">
            <label htmlFor={roleId} className="block text-sm font-medium">
              תפקיד
            </label>
            <select
              id={roleId}
              className={SELECT_CLASS}
              value={role}
              onChange={(e) => setRole(e.target.value as AgencyMemberRole)}
            >
              <option value="agent">{AGENCY_ROLE_LABELS.agent}</option>
              {isOwner ? <option value="admin">{AGENCY_ROLE_LABELS.admin}</option> : null}
            </select>
          </div>
          <Button type="submit" disabled={busy} className="gap-2">
            <UserPlus className="h-4 w-4" />
            הזמנה
          </Button>
          <p id={hintId} className="text-xs text-muted-foreground sm:col-span-3">
            הכתובת שמופיעה אחרי <bdi dir="ltr">/agent/</bdi> בפרופיל הציבורי של המתווך, לדוגמה{' '}
            <bdi dir="ltr">dana-cohen</bdi>. אפשר גם להדביק את הקישור המלא. נדרש פרופיל מפורסם.
          </p>
        </form>
        {!isPublished ? (
          <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
            הצוות יוצג בעמוד המשרד רק לאחר פרסום פרופיל המשרד.
          </p>
        ) : null}

        {members === null ? null : members.length === 0 ? (
          <p className="text-sm text-muted-foreground">עדיין אין מתווכים במשרד.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border" aria-label="חברי המשרד">
            {members.map((m) => {
              const canEdit = m.status !== 'declined' && (isOwner || m.role === 'agent');
              return (
                <li key={m.brokerUserId} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                  <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    <p className="break-words font-medium">{m.displayName}</p>
                    <p className="text-xs text-muted-foreground">
                      {AGENCY_ROLE_LABELS[m.role]}
                      {m.status === 'active' && !m.displayOnProfile ? ' · לא מוצג בעמוד המשרד' : ''}
                    </p>
                  </div>
                  <Badge variant={STATUS_VARIANT[m.status]}>{AGENCY_STATUS_LABELS[m.status]}</Badge>
                  {isOwner && m.status === 'active' ? (
                    <select
                      aria-label={`תפקיד של ${m.displayName}`}
                      className="h-9 rounded-lg border border-border bg-muted/50 px-2 text-xs"
                      value={m.role}
                      disabled={busy}
                      onChange={(e) =>
                        void run(
                          () =>
                            setAgencyMemberRole(agencyProfileId, m.brokerUserId, e.target.value as AgencyMemberRole),
                          'התפקיד עודכן',
                        )
                      }
                    >
                      <option value="agent">{AGENCY_ROLE_LABELS.agent}</option>
                      <option value="admin">{AGENCY_ROLE_LABELS.admin}</option>
                    </select>
                  ) : null}
                  {canEdit ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(`להסיר את ${m.displayName} מהמשרד?`)) return;
                        void run(() => removeAgencyMember(agencyProfileId, m.brokerUserId), 'הוסר/ה מהמשרד');
                      }}
                    >
                      {m.status === 'invited' ? 'ביטול הזמנה' : 'הסרה'}
                      <span className="sr-only"> — {m.displayName}</span>
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
