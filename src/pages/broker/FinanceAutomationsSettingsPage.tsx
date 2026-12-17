import { ArrowRight, Sparkles } from 'lucide-react';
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
import {
  loadFinanceAutomationPrefs,
  saveFinanceAutomationPrefs,
} from '../../lib/services/financeAutomationPrefsService';
import { cn } from '../../lib/utils';

type Props = {
  /** Base path prefix for breadcrumbs (`/broker` or `/admin`). */
  basePath: '/broker' | '/admin';
};

export function FinanceAutomationsSettingsPage({ basePath }: Props) {
  const { user } = useAuth();
  const settingsSelf = `${basePath}/settings/finance-automations`;
  const backToSettings = `${basePath}/settings`;
  useSetPageHeader('אוטומציות כספים', 'העדפות סנכרון — ללא חיובים אוטומטיים בשרת');

  const [prefs, setPrefs] = useState<FinanceAutomationPrefs>(() =>
    loadFinanceAutomationPrefsLocal(user?.id),
  );
  const [savedFlash, setSavedFlash] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void loadFinanceAutomationPrefs(user?.id).then((next) => {
      if (!cancelled) {
        setPrefs(next);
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
      void saveFinanceAutomationPrefs(user?.id, next).then(() => {
        setSavedFlash(true);
        window.setTimeout(() => setSavedFlash(false), 2000);
      });
    },
    [prefs, user?.id],
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <p className="text-sm text-meta">
        <Link to={backToSettings} className="inline-flex items-center gap-1 text-primary hover:underline">
          <ArrowRight className="h-4 w-4" />
          חזרה להגדרות
        </Link>
      </p>

      <FinanceCapabilitiesStrip settingsPath={settingsSelf} />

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