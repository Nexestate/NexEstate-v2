import { ExternalLink, Plug, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { testIntegrationConnection } from '../../lib/services/integrationConnectionService';
import { Button } from '../ui/Button';
import {
  PROVIDER_CATEGORY_LABELS,
  PROVIDER_STAGE_LABELS,
  providerStatus,
  providersByCategory,
} from '../../lib/integrations/providerRegistry';
import { Badge } from '../ui/Badge';

export function IntegrationsHub() {
  const [morningMsg, setMorningMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const runMorningSyntheticTest = async () => {
    setTesting(true);
    setMorningMsg(null);
    const result = await testIntegrationConnection({
      providerSlug: 'morning',
      credentials: { client_id: 'synthetic-test', client_secret: 'synthetic-test' },
      environment: 'sandbox',
    });
    setTesting(false);
  setMorningMsg(
      result.ok
        ? result.detail ?? 'החיבור הצליח'
        : `${result.detail ?? 'הבדיקה נכשלה'}${result.code ? ` (${result.code})` : ''}`,
    );
  };

  return (
    <div className="space-y-4" data-testid="integrations-hub">
      <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="space-y-1">
          <p className="font-medium">החיבור לספקים חיצוניים אופציונלי</p>
          <p className="text-muted-foreground">
            ניהול החיובים והתקבולים ב-NexEstate עובד גם ללא ספק. ספק יוצג כזמין רק לאחר שנבדק בסביבת Sandbox.
            מפתחות API לא יוזנו בדפדפן — החיבור יתבצע בצד השרת בלבד. שמירת מפתחות תתאפשר רק לאחר הגדרת הצפנה בשרת.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" disabled={testing} onClick={() => void runMorningSyntheticTest()}>
              {testing ? 'בודק…' : 'בדיקת חיבור (Sandbox, ללא שמירה)'}
            </Button>
            {morningMsg ? <span className="text-xs text-muted-foreground">{morningMsg}</span> : null}
          </div>
        </div>
      </div>

      {providersByCategory().map(([category, providers]) => (
        <section key={category} className="space-y-2">
          <h4 className="text-sm font-semibold text-muted-foreground">{PROVIDER_CATEGORY_LABELS[category]}</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {providers.map((p) => {
              const status = providerStatus(p);
              return (
                <li key={p.slug} className="rounded-xl border border-border p-3" data-provider={p.slug}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Plug className="h-4 w-4 text-muted-foreground" />
                      {p.name}
                    </span>
                    <Badge variant={status === 'active' ? 'success' : 'outline'}>{PROVIDER_STAGE_LABELS[status]}</Badge>
                  </div>
                  {p.capabilities.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-1">
                      {p.capabilities.map((c) => (
                        <li
                          key={c.key}
                          className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                          title={c.doc === 'documented' ? 'מופיע בתיעוד הרשמי של הספק' : 'לא אומת בתיעוד'}
                        >
                          {c.label}
                          {c.doc === 'not_verified' ? ' (לא אומת)' : ''}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {p.notes ? <p className="mt-2 text-xs text-muted-foreground">{p.notes}</p> : null}
                  {p.docsUrl ? (
                    <a
                      href={p.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      תיעוד הספק
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
