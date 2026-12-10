import { ExternalLink, Plug, ShieldCheck } from 'lucide-react';
import { useIntegrationConnections } from '../../hooks/useIntegrationConnections';
import { MorningIntegrationPanel } from './MorningIntegrationPanel';
import {
  PROVIDER_CATEGORY_LABELS,
  PROVIDER_STAGE_LABELS,
  providerStatus,
  providersByCategory,
} from '../../lib/integrations/providerRegistry';
import { Badge } from '../ui/Badge';

export function IntegrationsHub() {
  const { bySlug, refresh, loading } = useIntegrationConnections();

  return (
    <div className="space-y-4" data-testid="integrations-hub">
      <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="space-y-1">
          <p className="font-medium">החיבור לספקים חיצוניים אופציונלי</p>
          <p className="text-muted-foreground">
            ניהול החיובים והתקבולים ב-NexEstate עובד גם ללא ספק. מפתחות API נשמרים מוצפנים בשרת בלבד — לא בדפדפן.
            חיבור Production לספקים חסום עד להפעלה מבוקרת במערכת.
          </p>
          {loading ? <p className="text-xs text-muted-foreground">טוען סטטוס חיבורים…</p> : null}
        </div>
      </div>

      {providersByCategory().map(([category, providers]) => (
        <section key={category} className="space-y-2">
          <h4 className="text-sm font-semibold text-muted-foreground">{PROVIDER_CATEGORY_LABELS[category]}</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {providers.map((p) => {
              const status = providerStatus(p);
              const live = p.slug === 'morning' ? bySlug('morning') : undefined;
              const morningConnected = live?.status === 'connected';
              const badgeLabel =
                p.slug === 'morning' && morningConnected
                  ? 'מחובר בחשבון שלך'
                  : PROVIDER_STAGE_LABELS[status];
              const badgeVariant = p.slug === 'morning' && morningConnected ? 'success' : 'outline';
              return (
                <li key={p.slug} className="rounded-xl border border-border p-3" data-provider={p.slug}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Plug className="h-4 w-4 text-muted-foreground" />
                      {p.name}
                    </span>
                    <Badge variant={badgeVariant}>{badgeLabel}</Badge>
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
                  {p.slug === 'morning' &&
                  (status === 'active' || status === 'sandbox_tested' || status === 'mock_local') ? (
                    <MorningIntegrationPanel connection={bySlug('morning')} onChanged={() => void refresh()} />
                  ) : null}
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
