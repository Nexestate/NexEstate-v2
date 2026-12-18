import { ArrowRight, Play, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FinanceCapabilitiesStrip } from '../../components/finance/FinanceCapabilitiesStrip';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardTitle } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import {
  DEFAULT_FINANCE_AUTOMATION_PREFS,
  FINANCE_AUTOMATION_META,
  loadFinanceAutomationPrefs as loadFinanceAutomationPrefsLocal,
  type FinanceAutomationId,
  type FinanceAutomationPrefs,
} from '../../lib/finance/financeAutomationPrefs';
import { runFinanceAutomationsScan } from '../../lib/finance/financeAutomationsEngine';
import {
  loadFinanceAutomationPrefs,
  saveFinanceAutomationPrefs,
} from '../../lib/services/financeAutomationPrefsService';
import { cn } from '../../lib/utils';

type Props = {
  basePath: '/broker' | '/admin';
};

export function FinanceAutomationsSettingsPage({ basePath }: Props) {
  const { user } = useAuth();
  const settingsSelf = `${basePath}/settings/finance-automations`;
  const backToSettings = `${basePath}/settings`;
  useSetPageHeader('אוטומציות כספים', 'העדפות מסונכרנות — dry-run בלבד, ללא חיובים אוטומטיים');

  const [prefs, setPrefs] = useState<FinanceAutomationPrefs>(() =>
    loadFinanceAutomationPrefsLocal(user?.id),
  );
  const [savedFlash, setSavedFlash] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dryRunBusy, setDryRunBusy] = useState(false);
  const [dryRunSummary, setDryRunSummary] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void loadFinanceAutomationPrefs(user?.id)
      .then((next) => {
        if (!cancelled) {
          setPrefs(next);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDryRunSummary(err instanceof Error ? err.message : 'טעינת העדפות נכשלה');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const ids = useMemo(
    () => Object.keys(DEFAULT_FINANCE_AUTOMATION_PREFS) as FinanceAutomationId[],
    [],
  );

  const toggle = useCallback(
    (id: FinanceAutomationId) => {
      const next = { ...prefs, [id]: !prefs[id] };
      setPrefs(next);
      void saveFinanceAutomationPrefs(user?.id, next)
        .then(() => {
          setSavedFlash(true);
          window.setTimeout(() => setSavedFlash(false), 2000);
        })
        .catch((err: unknown) => {
          setPrefs(prefs);
          setDryRunSummary(err instanceof Error ? err.message : 'שמירת העדפות נכשלה');
        });
    },
    [prefs, user?.id],
  );

  const runDryRun = useCallback(() => {
    if (!user?.id) {
      setDryRunSummary('יש להתחבר כדי להריץ סימולציה.');
      return;
    }
    setDryRunBusy(true);
    setDryRunSummary(null);
    void runFinanceAutomationsScan({
      recipientUserId: user.id,
      dryRun: true,
    })
      .then((result) => {
        const stubCount = result.approvedActionStubs.length;
        setDryRunSummary(
          `סימולציה הושלמה: ${result.payloads.length} התראות מוכנות, ${stubCount} פעולות מאושרות (stub) — ללא כתיבה לשרת.`,
        );
      })
      .catch(() => {
        setDryRunSummary('הסימולציה נכשלה. בדקו חיבור והרשאות קריאה בלבד.');
      })
      .finally(() => setDryRunBusy(false));
  }, [user?.id]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <p className="text-sm text-meta">
        <Link to={backToSettings} className="inline-flex items-center gap-1 text-primary hover:underline">
          <ArrowRight className="h-4 w-4" />
          חזרה להגדרות
        </Link>
      </p>

      <FinanceCapabilitiesStrip settingsPath={settingsSelf} userId={user?.id} />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <CardTitle>אוטומציות כספים</CardTitle>
            {savedFlash ? <Badge variant="success">נשמר</Badge> : null}
            {loading ? <Badge variant="outline">טוען…</Badge> : null}
          </div>
          <p className="text-meta text-sm leading-relaxed">
            העדפות נשמרות במכשיר ומסתנכרנות לחשבון כשטבלת השרת פעילה (מיגרציה מוחזקת — לא בפרוד).
            אין שליחת מייל אוטומטית, אין יצירת חיובים ואין גבייה אוטומטית.
          </p>
          <ul className="space-y-3">
            {ids.map((id) => {
              const meta = FINANCE_AUTOMATION_META[id];
              return (
                <li
                  key={id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-border/80 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{meta.title}</p>
                    <p className="text-meta text-sm">{meta.description}</p>
                    {meta.planned ? (
                      <Badge variant="outline" className="mt-2">
                        בשלב תכנון
                      </Badge>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs[id]}
                    disabled={loading}
                    onClick={() => toggle(id)}
                    className={cn(
                      'relative h-7 w-12 shrink-0 rounded-full border transition-colors',
                      prefs[id] ? 'border-primary bg-primary/30' : 'border-border bg-muted/40',
                      loading && 'opacity-50',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 h-6 w-6 rounded-full bg-background shadow transition-[inset-inline-start]',
                        prefs[id] ? 'start-5' : 'start-0.5',
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">סימולציית dry-run</p>
              <p className="text-meta text-sm">סריקת חוזים ותשלומים לקריאה בלבד + הכנת התראות פנימיות.</p>
              {dryRunSummary ? <p className="text-sm mt-2 text-foreground/90">{dryRunSummary}</p> : null}
            </div>
            <button
              type="button"
              disabled={dryRunBusy || loading}
              onClick={runDryRun}
              className="inline-flex min-h-10 h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {dryRunBusy ? 'מריץ…' : 'הרץ סימולציה'}
            </button>
          </div>
          <Link
            to={basePath === '/admin' ? '/broker/reports' : `${basePath}/reports`}
            className="inline-flex min-h-10 h-10 items-center justify-center rounded-xl border border-border bg-transparent px-3 text-sm font-medium hover:bg-muted"
          >
            מעבר לדוחות וניתוחים
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}