import { useEffect, useState } from 'react';
import { Badge } from '../ui/Badge';
import { DetailSection } from '../ui/DetailPanel';
import {
  TENANT_MESSAGE_RECIPIENT_STATUS_LABELS,
  fetchTenantMessageHistory,
  type TenantMessageHistoryEntry,
} from '../../lib/services/tenantMessagingService';

const CHANNEL_LABELS: Record<string, string> = { in_app: 'תיעוד פנימי', email: 'אימייל' };

type TenantMessageHistoryProps = {
  tenantId: string;
  refreshKey?: number;
};

export function TenantMessageHistory({ tenantId, refreshKey = 0 }: TenantMessageHistoryProps) {
  const [rows, setRows] = useState<TenantMessageHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchTenantMessageHistory(tenantId)
      .then((data) => {
        if (!cancelled) {
          setRows(data);
          setError(null);
        }
      })
      .catch(() => !cancelled && setError('טעינת היסטוריית ההודעות נכשלה'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tenantId, refreshKey]);

  return (
    <DetailSection title={`היסטוריית הודעות (${rows.length})`}>
      {loading ? (
        <p className="text-meta text-sm">טוען…</p>
      ) : error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : rows.length === 0 ? (
        <p className="text-meta text-sm">לא נשלחו הודעות לשוכר זה.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto" data-testid="tenant-message-history">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border/60 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{r.batch.subject}</span>
                <Badge variant={r.status === 'failed' ? 'destructive' : 'outline'}>
                  {TENANT_MESSAGE_RECIPIENT_STATUS_LABELS[r.status]}
                </Badge>
              </div>
              <p className="text-meta mt-1 text-xs">
                {new Date(r.batch.created_at).toLocaleString('he-IL')} · {CHANNEL_LABELS[r.batch.channel] ?? r.batch.channel}
                {r.recipient_email ? ` · ${r.recipient_email}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}
