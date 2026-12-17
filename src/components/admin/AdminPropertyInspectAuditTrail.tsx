import { ClipboardList, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import {
  fetchAdminPropertyInspectServerAudit,
  listAdminPropertyInspectSessionAudit,
  type AdminPropertyInspectSessionEntry,
} from '../../lib/adminPropertyInspectAudit';
import {
  adminAuditActionLabel,
  adminAuditResultLabel,
  type AdminActionAuditRow,
} from '../../lib/services/adminUsersService';
import { formatShortDate } from '../../lib/propertyWorkspace';

type Props = {
  propertyId: string;
  viewMode: AdminPropertyInspectSessionEntry['viewMode'];
};

export function AdminPropertyInspectAuditTrail({ propertyId, viewMode }: Props) {
  const [sessionRows, setSessionRows] = useState<AdminPropertyInspectSessionEntry[]>([]);
  const [serverRows, setServerRows] = useState<AdminActionAuditRow[]>([]);
  const [serverStatus, setServerStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle');

  useEffect(() => {
    setSessionRows(listAdminPropertyInspectSessionAudit(propertyId));
  }, [propertyId]);

  useEffect(() => {
    let cancelled = false;
    setServerStatus('loading');
    void fetchAdminPropertyInspectServerAudit(propertyId, 12)
      .then((rows) => {
        if (cancelled) return;
        setServerRows(rows);
        setServerStatus(rows.length ? 'idle' : 'empty');
      })
      .catch(() => {
        if (cancelled) return;
        setServerStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId]);

  return (
    <Card className="border-dashed">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <ClipboardList className="h-4 w-4 text-primary" />
          יומן צפיות (סשן)
          <Badge variant="outline" className="text-xs font-normal">
            {viewMode === 'platform_inspect' ? 'פלטפורמה' : 'עסקי'}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          רישום מקומי לסשן בלבד; כתיבה ל־admin_action_audit דורשת RPC בשרת.
        </p>
        {sessionRows.length === 0 ? (
          <p className="text-muted-foreground">אין רישומי צפייה בסשן.</p>
        ) : (
          <ul className="space-y-2">
            {sessionRows.slice(0, 8).map((row) => (
              <li key={row.id} className="rounded-lg border px-3 py-2 text-xs">
                {row.propertyTitle} · {new Date(row.at).toLocaleString('he-IL')}
              </li>
            ))}
          </ul>
        )}
        <div className="border-t pt-3">
          <p className="mb-2 inline-flex items-center gap-1 font-medium">
            <Server className="h-3.5 w-3.5" />
            ביקורת שרת (קריאה)
          </p>
          {serverStatus === 'loading' && <p className="text-muted-foreground">טוען…</p>}
          {serverStatus === 'error' && (
            <p className="text-muted-foreground">לא ניתן לטעון ביקורת שרת.</p>
          )}
          {serverStatus === 'empty' && (
            <p className="text-muted-foreground">אין רשומות שרת (ממתין ל־admin_property_inspect RPC).</p>
          )}
          {serverRows.map((row) => (
            <div key={row.id} className="text-xs text-muted-foreground">
              {adminAuditActionLabel(row.action_type)} · {formatShortDate(row.created_at)} ·{' '}
              {adminAuditResultLabel(row.result)}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}