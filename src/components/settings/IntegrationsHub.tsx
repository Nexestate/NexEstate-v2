import { AlertTriangle, ExternalLink, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useIntegrationConnections } from '../../hooks/useIntegrationConnections';
import {
  deriveIntegrationState,
  INTEGRATION_STATE_LABELS,
  INTEGRATION_STATE_TONE,
  PROVIDER_PRESENTATION,
} from '../../lib/integrations/integrationPresentation';
import {
  PROVIDER_CATEGORY_LABELS,
  providerStatus,
  providersByCategory,
  type ProviderEntry,
} from '../../lib/integrations/providerRegistry';
import { Badge } from '../ui/Badge';
import { SlidePanel } from '../ui/SlidePanel';
import { IntegrationCard, ProviderLogo } from './IntegrationCard';
import { IntegrationCredentialsPanel } from './IntegrationCredentialsPanel';
import { MorningIntegrationPanel } from './MorningIntegrationPanel';

export function IntegrationsHub() {
  const { bySlug, refresh, loading, error } = useIntegrationConnections();
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const groups = providersByCategory();

  const states = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deriveIntegrationState>>();
    for (const [, providers] of groups) {
      for (const p of providers) map.set(p.slug, deriveIntegrationState(p, bySlug(p.slug)));
    }
    return map;
  }, [groups, bySlug]);

  const counts = useMemo(() => {
    let connected = 0;
    let sandbox = 0;
    let attention = 0;
    let available = 0;
    for (const s of states.values()) {
      if (s === 'connected') connected += 1;
      else if (s === 'sandbox') sandbox += 1;
      else if (s === 'error' || s === 'action_required') attention += 1;
      else if (s === 'not_connected') available += 1;
    }
    return { connected, sandbox, attention, available };
  }, [states]);

  const openProvider = groups.flatMap(([, ps]) => ps).find((p) => p.slug === openSlug) ?? null;

  return (
    <div className="space-y-6" data-testid="integrations-hub">
      <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/30 p-4 text-sm">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <p className="font-medium">החיבור לספקים חיצוניים הוא אופציונלי</p>
          <p className="text-muted-foreground">
            ניהול החיובים והתקבולים ב-NexEstate עובד גם ללא ספק. פרטי ההתחברות נשמרים מוצפנים בשרת בלבד. סטטוס
            «מחובר» מוצג רק לאחר בדיקה מוצלחת מול הספק.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs" aria-live="polite">
        {loading ? (
          <span className="text-muted-foreground">טוען סטטוס חיבורים…</span>
        ) : error ? (
          <span className="inline-flex items-center gap-1.5 text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            לא הצלחנו לטעון את סטטוס החיבורים. המידע המוצג עשוי להיות חלקי.
          </span>
        ) : (
          <>
            <span className="rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-success">
              מחוברים: {counts.connected}
            </span>
            {counts.sandbox > 0 ? (
              <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-primary">
                סביבת בדיקות: {counts.sandbox}
              </span>
            ) : null}
            <span className="rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-warning">
              דורשים טיפול: {counts.attention}
            </span>
            <span className="rounded-full border border-border px-2.5 py-1 text-muted-foreground">
              זמינים לחיבור: {counts.available}
            </span>
          </>
        )}
      </div>

      {groups.map(([category, providers]) => (
        <section key={category} className="space-y-3" aria-labelledby={`int-cat-${category}`}>
          <h4 id={`int-cat-${category}`} className="text-sm font-semibold text-foreground">
            {PROVIDER_CATEGORY_LABELS[category]}
          </h4>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {providers.map((p) => (
              <IntegrationCard
                key={p.slug}
                provider={p}
                state={states.get(p.slug) ?? 'not_connected'}
                connection={bySlug(p.slug)}
                productionEnabled={providerStatus(p) === 'active'}
                onOpen={() => setOpenSlug(p.slug)}
              />
            ))}
          </ul>
        </section>
      ))}

      <SlidePanel
        open={Boolean(openProvider)}
        onClose={() => setOpenSlug(null)}
        title={openProvider ? `חיבור ${openProvider.name}` : ''}
      >
        {openProvider ? (
          <IntegrationDetail
            provider={openProvider}
            onChanged={() => void refresh()}
            connection={bySlug(openProvider.slug)}
            state={states.get(openProvider.slug) ?? 'not_connected'}
          />
        ) : null}
      </SlidePanel>
    </div>
  );
}

function IntegrationDetail({
  provider,
  connection,
  state,
  onChanged,
}: {
  provider: ProviderEntry;
  connection: ReturnType<ReturnType<typeof useIntegrationConnections>['bySlug']>;
  state: ReturnType<typeof deriveIntegrationState>;
  onChanged: () => void;
}) {
  const meta = PROVIDER_PRESENTATION[provider.slug];
  const productionEnabled = providerStatus(provider) === 'active';

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ProviderLogo provider={provider} size="lg" />
        <div className="min-w-0">
          <p className="font-semibold">{provider.name}</p>
          <p className="text-meta text-xs">{PROVIDER_CATEGORY_LABELS[provider.category]}</p>
          <Badge variant={INTEGRATION_STATE_TONE[state]} className="mt-1">
            {INTEGRATION_STATE_LABELS[state]}
          </Badge>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">{meta?.description}</p>

      {state === 'error' ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          הבדיקה האחרונה מול הספק נכשלה. בדקו את פרטי ההתחברות ונסו שוב.
        </div>
      ) : null}
      {state === 'action_required' ? (
        <div role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          החיבור לא נבדק לאחרונה. הזינו את פרטי ההתחברות ובצעו בדיקה כדי לאמת שהוא עדיין פעיל.
        </div>
      ) : null}
      {!productionEnabled ? (
        <p className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          בשלב זה ניתן לחבר ספק זה בסביבת בדיקות (Sandbox) בלבד. לא מתבצעות פעולות אמיתיות מול הספק — לא הפקת מסמכים
          ולא חיובים.
        </p>
      ) : null}

      {provider.slug === 'morning' ? (
        <MorningIntegrationPanel connection={connection} onChanged={onChanged} />
      ) : meta?.credentialFields ? (
        <IntegrationCredentialsPanel
          providerSlug={provider.slug}
          providerName={provider.name}
          title="פרטי התחברות"
          connection={connection}
          onChanged={onChanged}
          fields={meta.credentialFields}
        />
      ) : null}

      {provider.capabilities.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">יכולות לפי תיעוד הספק</p>
          <ul className="flex flex-wrap gap-1.5">
            {provider.capabilities.map((c) => (
              <li key={c.key} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {c.label}
                {c.doc === 'not_verified' ? ' (לא אומת)' : ''}
              </li>
            ))}
          </ul>
          <p className="text-meta text-[11px]">יכולת המופיעה בתיעוד הספק אינה מעידה שהיא נתמכת כבר ב-NexEstate.</p>
        </div>
      ) : null}

      {provider.notes ? <p className="text-xs text-muted-foreground">{provider.notes}</p> : null}

      {provider.docsUrl ? (
        <a
          href={provider.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          תיעוד הספק
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
