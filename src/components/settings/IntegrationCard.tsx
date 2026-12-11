import { AlertTriangle, CheckCircle2, Clock, Plug, Settings2, XCircle } from 'lucide-react';
import type { ProviderEntry } from '../../lib/integrations/providerRegistry';
import { PROVIDER_CATEGORY_LABELS } from '../../lib/integrations/providerRegistry';
import {
  INTEGRATION_STATE_LABELS,
  INTEGRATION_STATE_TONE,
  PROVIDER_PRESENTATION,
  type IntegrationDisplayState,
} from '../../lib/integrations/integrationPresentation';
import type { IntegrationConnectionPublic } from '../../lib/services/integrationConnectionService';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

const STATE_ICON: Record<IntegrationDisplayState, typeof Plug> = {
  connected: CheckCircle2,
  sandbox: CheckCircle2,
  not_connected: Plug,
  action_required: AlertTriangle,
  error: XCircle,
  coming_soon: Clock,
};

const DATE = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });

export function ProviderLogo({ provider, size = 'md' }: { provider: ProviderEntry; size?: 'md' | 'lg' }) {
  const logo = PROVIDER_PRESENTATION[provider.slug]?.logo;
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-xl border border-border/60 bg-white',
        size === 'lg' ? 'h-14 w-14 p-2' : 'h-11 w-11 p-1.5',
      )}
    >
      {logo ? (
        <img src={logo} alt={`לוגו ${provider.name}`} className="h-full w-full object-contain" loading="lazy" />
      ) : (
        <Plug className="h-5 w-5 text-slate-500" aria-hidden />
      )}
    </div>
  );
}

interface IntegrationCardProps {
  provider: ProviderEntry;
  state: IntegrationDisplayState;
  connection?: IntegrationConnectionPublic;
  productionEnabled: boolean;
  onOpen: () => void;
}

export function IntegrationCard({ provider, state, connection, productionEnabled, onOpen }: IntegrationCardProps) {
  const meta = PROVIDER_PRESENTATION[provider.slug];
  const StateIcon = STATE_ICON[state];
  const comingSoon = state === 'coming_soon';
  const primaryLabel = comingSoon
    ? 'בקרוב'
    : state === 'not_connected'
      ? 'חיבור'
      : state === 'error' || state === 'action_required'
        ? 'תיקון החיבור'
        : 'ניהול החיבור';

  return (
    <li
      data-provider={provider.slug}
      data-state={state}
      className={cn(
        'flex flex-col rounded-2xl border bg-card p-4 transition-colors',
        state === 'error' ? 'border-destructive/40' : state === 'action_required' ? 'border-warning/40' : 'border-border/80',
        !comingSoon && 'hover:border-primary/40',
        comingSoon && 'opacity-75',
      )}
    >
      <div className="flex items-start gap-3">
        <ProviderLogo provider={provider} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h4 className="truncate text-sm font-semibold text-foreground">{provider.name}</h4>
            <Badge variant={INTEGRATION_STATE_TONE[state]} className="gap-1">
              <StateIcon className="h-3 w-3" aria-hidden />
              {INTEGRATION_STATE_LABELS[state]}
            </Badge>
          </div>
          <p className="text-meta mt-0.5 text-xs">{PROVIDER_CATEGORY_LABELS[provider.category]}</p>
        </div>
      </div>

      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{meta?.description}</p>

      {!comingSoon ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {connection?.last_tested_at
            ? `נבדק לאחרונה: ${DATE.format(new Date(connection.last_tested_at))}`
            : productionEnabled
              ? 'טרם נבדק חיבור'
              : 'זמין כרגע בסביבת בדיקות (Sandbox) בלבד'}
        </p>
      ) : null}

      <div className="mt-4 flex items-center gap-2 border-t border-border/60 pt-3">
        <Button
          type="button"
          size="sm"
          variant={state === 'not_connected' ? 'default' : 'outline'}
          disabled={comingSoon}
          onClick={onOpen}
          className="gap-1.5"
          aria-label={`${primaryLabel} — ${provider.name}`}
        >
          {state === 'not_connected' ? <Plug className="h-4 w-4" aria-hidden /> : <Settings2 className="h-4 w-4" aria-hidden />}
          {primaryLabel}
        </Button>
      </div>
    </li>
  );
}
