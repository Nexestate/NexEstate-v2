import { useFutureLeaseActivationRefresh } from '../../hooks/useActivateDueFutureLeases';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { loadIsolatedAtomicState } from '../../lib/aiLease/isolatedAtomicSave';
import {
  chronologicalLeases,
  historyTitleHe,
  listRentalHistory,
  type RentalHistoryScope,
} from '../../lib/aiLease/rentalHistory';
import {
  historyPeriodLabel,
  historyRentLabel,
  historyTenantLabel,
  historyUnitLabel,
  type HistoryCatalogNames,
} from '../../lib/aiLease/rentalHistoryDisplay';
import { activateDueFutureLeases } from '../../lib/aiLease/futureLeaseActivation';
import { saveIsolatedAtomicState } from '../../lib/aiLease/isolatedAtomicSave';
import {
  fetchRentalHistory,
  fetchRentalTimeline,
  type RentalHistorySource,
  type RentalTimelineLease,
} from '../../lib/services/rentalHistoryService';
import type { IsolatedSaveHistory } from '../../lib/aiLease/isolatedAtomicSave';
import { correctLeaseImportIfEnabled } from '../../lib/aiLease/leaseImportPersist';
import { isAiLeasePersistToDatabaseEnabled } from '../../lib/productCapabilities';
import { Button } from '../ui/Button';

function isolatedTenantName(state: ReturnType<typeof loadIsolatedAtomicState>, id?: string | null): string {
  if (!id) return '—';
  return state.tenants.find((row) => row.id === id)?.display_name ?? id;
}

function isolatedUnitLabel(state: ReturnType<typeof loadIsolatedAtomicState>, ids?: string[] | null, fallback?: string | null): string {
  const list = ids?.length ? ids : fallback ? [fallback] : [];
  if (list.length === 0) return '—';
  return list
    .map((id) => state.units.find((row) => row.id === id || row.catalog_unit_id === id)?.unit_number ?? id)
    .join(', ');
}

function timelineLabel(timeline: RentalTimelineLease['timeline']): string {
  if (timeline === 'previous') return 'קודם';
  if (timeline === 'future') return 'עתידי';
  return 'נוכחי';
}

export function RentalHistoryPanel({
  scope,
  title = 'היסטוריית שכירות',
}: {
  scope: RentalHistoryScope;
  title?: string;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [dbHistory, setDbHistory] = useState<IsolatedSaveHistory[] | null>(null);
  const [timeline, setTimeline] = useState<RentalTimelineLease[]>([]);
  const [catalog, setCatalog] = useState<HistoryCatalogNames>({});
  const [source, setSource] = useState<RentalHistorySource>('isolated');
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctReason, setCorrectReason] = useState('');
  const [correctMessage, setCorrectMessage] = useState<string | null>(null);

  const [revision, setRevision] = useState(0);
  const view = useMemo(() => {
    if (!userId) return { history: [], leases: [], blocked: [] as string[], state: null };
    const state = loadIsolatedAtomicState(userId);
    const persistOn = isAiLeasePersistToDatabaseEnabled();
    const activation = persistOn
      ? { activatedLeaseIds: [] as string[], blocked: [] as { messageHe: string }[], state }
      : activateDueFutureLeases(state);
    if (!persistOn && activation.activatedLeaseIds.length > 0) {
      saveIsolatedAtomicState(userId, activation.state);
    }
    const next = activation.activatedLeaseIds.length > 0 ? activation.state : state;
    return {
      history: listRentalHistory(next, scope),
      leases: chronologicalLeases(next, scope),
      blocked: activation.blocked.map((row) => row.messageHe),
      state: next,
    };
  }, [scope.leaseId, scope.propertyId, scope.tenantId, scope.unitId, userId, revision]);

  useFutureLeaseActivationRefresh(() => setRevision((value) => value + 1));
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void Promise.all([fetchRentalHistory(userId, scope), fetchRentalTimeline(userId, scope)])
      .then(([historyResult, timelineResult]) => {
        if (cancelled) return;
        setSource(historyResult.source);
        setDbHistory(historyResult.source === 'database' ? historyResult.rows : null);
        setTimeline(timelineResult.leases);
        setCatalog(timelineResult.catalog);
      })
      .catch(() => {
        if (!cancelled) {
          setSource('unavailable');
          setDbHistory(null);
          setTimeline([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scope.leaseId, scope.propertyId, scope.tenantId, scope.unitId, userId]);

  if (!userId || !view.state) return null;
  const state = view.state;
  const liveHistory = source === 'database' ? (dbHistory ?? []) : [];
  const isolatedHistory = source === 'database' ? [] : view.history;
  const history = liveHistory;
  const sourceLabel =
    source === 'database'
      ? 'היסטוריה קבועה ממסד הנתונים.'
      : source === 'unavailable'
        ? 'טבלת ההיסטוריה אינה זמינה בשרת. לא מוצגת היסטוריה מקומית כאילו היא היסטוריה עסקית.'
        : 'אין היסטוריה עסקית מהשרת במצב זה.';

  const tenantLabel = (row: IsolatedSaveHistory, id?: string | null) =>
    historyTenantLabel(row, id, catalog, isolatedTenantName(state, id));

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card/60 p-3" data-testid="rental-history-panel">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{sourceLabel}</p>
      {view.blocked.length > 0 ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="alert">
          {view.blocked.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}
      {source === 'isolated' ? (
        <p className="text-sm text-muted-foreground">היסטוריה עסקית מהשרת אינה מוצגת במצב הדגמה.</p>
      ) : source === 'unavailable' && timeline.length === 0 ? (
        <p className="text-sm text-muted-foreground">אין כרגע היסטוריית שכירות מהשרת להצגה.</p>
      ) : source === 'database' && timeline.length === 0 && history.length === 0 ? (
        <p className="text-sm text-muted-foreground">אין עדיין היסטוריית שכירות לרשומה זו.</p>
      ) : null}
      {source !== 'isolated' && timeline.length > 0 ? (
        <ol className="space-y-1 text-sm" data-testid="rental-history-timeline">
          {timeline.map((lease) => (
            <li key={lease.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/30 px-2 py-1.5">
              <span>
                {timelineLabel(lease.timeline)}
                {' · '}
                {lease.tenantName}
                {' · יחידה '}
                {lease.unitNumber}
                {' · '}
                {lease.startDate ? formatBusinessDate(lease.startDate) : '—'}
                {' – '}
                {lease.endDate ? formatBusinessDate(lease.endDate) : '—'}
              </span>
              <span className="text-muted-foreground">{lease.monthlyRent != null ? `${lease.monthlyRent} ₪` : 'חסר'}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {source !== 'database' && (view.leases.length > 0 || isolatedHistory.length > 0) ? (
        <div className="rounded-lg border border-dashed border-border px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">סביבה מבודדת במכשיר — אינה היסטוריה מהשרת</p>
          {view.leases.length > 0 ? (
            <ol className="mt-2 space-y-1 text-sm">
              {view.leases.map((lease) => (
                <li key={lease.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/30 px-2 py-1.5">
                  <span>
                    {lease.timeline === 'previous' ? 'קודם' : lease.timeline === 'future' ? 'עתידי' : 'נוכחי'}
                    {' · '}
                    {isolatedTenantName(state, lease.tenant_id)}
                    {' · '}
                    {lease.start_date ? formatBusinessDate(lease.start_date) : '—'}
                    {' – '}
                    {lease.end_date ? formatBusinessDate(lease.end_date) : '—'}
                  </span>
                  <span className="text-muted-foreground">{lease.monthly_rent != null ? `${lease.monthly_rent} ₪` : 'חסר'}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {isolatedHistory.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              {isolatedHistory.map((row) => (
                <li key={`${row.idempotencyKey}-${row.at}`}>{historyTitleHe(row)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {history.length > 0 ? (
        <ul className="space-y-2">
          {history.map((row) => (
            <li key={`${row.idempotencyKey}-${row.at}`} className="rounded-lg border border-border/70 px-3 py-2 text-sm">
              <p className="font-medium">{historyTitleHe(row)}</p>
              <p className="text-muted-foreground">
                ביצוע {formatBusinessDate(new Date(row.at).toISOString())}
                {row.effectiveDate ? ` · תחולה ${formatBusinessDate(row.effectiveDate)}` : ''}
              </p>
              <p>
                שוכר קודם: {tenantLabel(row, row.previousTenantId)} · שוכר חדש: {tenantLabel(row, row.tenantId)}
              </p>
              <p className="text-muted-foreground">
                תקופה אחרי הפעולה: {historyPeriodLabel(row.after)} · שכירות {historyRentLabel(row.after)}
              </p>
              <p className="text-muted-foreground">
                חוזה קודם: {row.previousLeaseId ?? '—'} · חוזה חדש: {row.leaseId}
              </p>
              <p className="text-muted-foreground">
                יחידות: {historyUnitLabel(row, catalog, isolatedUnitLabel(state, row.unitIds, row.unitId))}
              </p>
              {row.actorUserId ? <p className="text-muted-foreground">בוצע על ידי: {row.actorUserId}</p> : null}
              {row.approvedByUserId ? <p className="text-muted-foreground">אושר על ידי: {row.approvedByUserId}</p> : null}
              {row.reason ? <p>סיבה: {row.reason}</p> : null}
              {row.notes ? <p>הערות: {row.notes}</p> : null}
              {row.before || row.after ? (
                <p className="text-muted-foreground">
                  לפני: שוכר {tenantLabel(row, String((row.before?.tenant as { id?: string } | undefined)?.id ?? row.before?.tenantId ?? row.previousTenantId ?? ''))} · שכירות {historyRentLabel(row.before)}
                  {' · '}
                  אחרי: שוכר {tenantLabel(row, String((row.after?.tenant as { id?: string } | undefined)?.id ?? row.after?.tenantId ?? row.tenantId ?? ''))} · שכירות {historyRentLabel(row.after)}
                </p>
              ) : null}
              {row.linkedDocuments?.length ? <p>מסמכים: {row.linkedDocuments.join(', ')}</p> : null}
              {source === 'database' && row.historyId && row.operation !== 'correction' ? (
                <div className="mt-2 space-y-2">
                  {correctingId === row.historyId ? (
                    <>
                      <label className="block text-xs text-muted-foreground">
                        סיבת תיקון
                        <input
                          className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1 text-sm"
                          value={correctReason}
                          onChange={(event) => setCorrectReason(event.target.value)}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            void correctLeaseImportIfEnabled({
                              historyId: row.historyId!,
                              reason: correctReason,
                              approved: true,
                            }).then((result) => {
                              setCorrectMessage(result.saved ? 'התיקון נשמר. ההיסטוריה הקודמת נשארה.' : result.blockedReasonHe);
                              if (result.saved) {
                                setCorrectingId(null);
                                setCorrectReason('');
                              }
                            });
                          }}
                        >
                          אשר תיקון
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setCorrectingId(null)}>
                          ביטול
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Button type="button" size="sm" variant="outline" onClick={() => setCorrectingId(row.historyId ?? null)}>
                      תקן פעולה עסקית
                    </Button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {correctMessage ? <p className="text-sm text-muted-foreground">{correctMessage}</p> : null}
      {!isAiLeasePersistToDatabaseEnabled() ? (
        <p className="text-xs text-muted-foreground">
          כתיבה עסקית לשרת כבויה. כיבוי הדגל אינו מבטל שמירה שכבר בוצעה.
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        חוזים ושוכרים קודמים נשמרים. חובות, תשלומים, פיקדונות וערבויות אינם עוברים אוטומטית בין שוכרים.
      </p>
    </section>
  );
}
