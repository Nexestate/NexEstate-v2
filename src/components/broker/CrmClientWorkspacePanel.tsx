import { useEffect, useState } from 'react';
import type { Client, Lead, SigningLink } from '../../types/domain';
import { CLIENT_TYPE_LABELS } from '../../types/domain';
import type { PropertyKind } from '../../types/domain';
import { PROPERTY_KIND_LABELS } from '../../lib/constants';
import { fetchClientActivity, fetchLeadsForClient, fetchSigningLinksForClient } from '../../lib/services';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { MoneyText } from '../ui/MoneyText';
import { PageSection } from '../ui/PageSection';
import { CrmLinkedTasks } from './CrmLinkedTasks';
import { CrmActivityTimeline } from './CrmActivityTimeline';
import { ClientPropertyMatchList } from './ClientPropertyMatchList';
import type { CrmActivityItem } from '../../lib/services/crmActivityService';
import type { ClientListingMatchExplanation } from '../../lib/clientMatchExplain';
import type { ClientListingOfferRow } from '../../lib/services/clientListingOfferService';
import {
  CLIENT_LISTING_SEARCH_SCOPE_LABELS,
  parseClientMatchingPreferences,
  type ClientListingSearchScope,
} from '../../lib/clientMatchingPreferences';
import { Button } from '../ui/Button';
import { Pencil } from 'lucide-react';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useSigningLinks } from '../../hooks/useSigningLinks';
import { SigningLinkManageModal } from '../signing/SigningLinkManageModal';
import { presentSigningLink } from '../../lib/signingLinkPresentation';

type Panel = 'overview' | 'preferences' | 'offers' | 'agreements' | 'links' | 'activity';

type Props = {
  client: Client;
  userId: string;
  clientMatches: ClientListingMatchExplanation[];
  clientMatchesLoading: boolean;
  clientOffers: ClientListingOfferRow[];
  matchScope: ClientListingSearchScope;
  onMatchScopeChange: (scope: ClientListingSearchScope) => void;
  onRefreshMatches: () => void;
  onMarkListingOffered: (listingId: string) => void;
  onDismissOffer: (offerId: string) => void;
  onEdit: () => void;
  onAddTask: () => void;
  onOpenTask: (task: import('../../types/domain').Task) => void;
  onOpenLead: (lead: Lead) => void;
};

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2.5 last:border-0">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="text-end text-sm font-medium">{value ?? '—'}</span>
    </div>
  );
}

function TabsRow({ value, onChange }: { value: Panel; onChange: (v: Panel) => void }) {
  const items: { id: Panel; label: string }[] = [
    { id: 'overview', label: 'סקירה' },
    { id: 'preferences', label: 'העדפות' },
    { id: 'offers', label: 'נכסים מוצעים' },
    { id: 'agreements', label: 'הסכמים' },
    { id: 'links', label: 'לידים' },
    { id: 'activity', label: 'פעילות' },
  ];
  return (
    <div className="flex flex-wrap gap-2 border-b border-border pb-3" role="tablist">
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          className={`min-h-10 rounded-xl px-3 text-sm font-medium ${
            value === t.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted/60'
          }`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function CrmClientWorkspacePanel({
  client,
  userId,
  clientMatches,
  clientMatchesLoading,
  clientOffers,
  matchScope,
  onMatchScopeChange,
  onRefreshMatches,
  onMarkListingOffered,
  onDismissOffer,
  onEdit,
  onAddTask,
  onOpenTask,
  onOpenLead,
}: Props) {
  const [panel, setPanel] = useState<Panel>('overview');
  const [linkedLeads, setLinkedLeads] = useState<Lead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [activityItems, setActivityItems] = useState<CrmActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [clientAgreements, setClientAgreements] = useState<SigningLink[]>([]);
  const [agreementsLoading, setAgreementsLoading] = useState(false);
  const [manageAgreement, setManageAgreement] = useState<SigningLink | null>(null);
  const { openQuickAdd } = useQuickAdd();
  const { emailSigningLink } = useSigningLinks();

  useEffect(() => {
    if (panel !== 'activity') return;
    setActivityLoading(true);
    void fetchClientActivity(userId, userId, client).then((rows) => {
      setActivityItems(rows);
      setActivityLoading(false);
    });
  }, [panel, userId, client]);

  useEffect(() => {
    if (panel !== 'agreements') return;
    setAgreementsLoading(true);
    void fetchSigningLinksForClient(userId, client).then((rows) => {
      setClientAgreements(rows);
      setAgreementsLoading(false);
    });
  }, [panel, userId, client]);

  useEffect(() => {
    if (panel !== 'links') return;
    setLeadsLoading(true);
    void fetchLeadsForClient(userId, client.id).then((rows) => {
      setLinkedLeads(rows);
      setLeadsLoading(false);
    });
  }, [panel, userId, client.id]);

  return (
    <div className="space-y-4">
      <TabsRow value={panel} onChange={setPanel} />

      {panel === 'activity' ? (
        <CrmActivityTimeline items={activityItems} loading={activityLoading} />
      ) : null}

      {panel === 'overview' ? (
        <PageSection variant="plain" title="פרטי התקשרות">
          <DetailRow label="שם" value={client.full_name} />
          <DetailRow label="סוג" value={CLIENT_TYPE_LABELS[client.type]} />
          <DetailRow
            label="טלפון"
            value={
              client.phone ? (
                <a href={`tel:${client.phone}`} className="text-link hover:underline">
                  {client.phone}
                </a>
              ) : (
                '—'
              )
            }
          />
          <DetailRow
            label="אימייל"
            value={
              client.email ? (
                <a href={`mailto:${client.email}`} className="text-link hover:underline">
                  {client.email}
                </a>
              ) : (
                '—'
              )
            }
          />
          <DetailRow label="מקור" value={client.source} />
          <DetailRow label="הערות" value={client.notes} />
          <div className="flex flex-wrap gap-2 pt-3">
            <Button type="button" size="sm" onClick={onAddTask}>
              משימה חדשה
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onEdit}>
              <Pencil className="h-4 w-4" />
              עריכה
            </Button>
          </div>
        </PageSection>
      ) : null}

      {panel === 'preferences' ? (
        <PageSection variant="plain" title="העדפות חיפוש">
          {(() => {
            const prefs = parseClientMatchingPreferences(client.matching_preferences);
            return (
              <>
                <DetailRow
                  label="סוג עסקה"
                  value={
                    prefs.dealType === 'sale'
                      ? 'מכירה'
                      : prefs.dealType === 'rent'
                        ? 'השכרה'
                        : prefs.dealType === 'any'
                          ? 'כל סוג'
                          : '—'
                  }
                />
                <DetailRow label="אזורים" value={prefs.regions?.join(', ')} />
                <DetailRow label="שכונות" value={prefs.neighborhoods?.join(', ')} />
              </>
            );
          })()}
          <DetailRow
            label="תקציב"
            value={
              client.budget_min && client.budget_max ? (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <MoneyText amount={client.budget_min} compact />
                  <span>–</span>
                  <MoneyText amount={client.budget_max} compact />
                </span>
              ) : (
                '—'
              )
            }
          />
          <DetailRow label="ערים מועדפות" value={client.preferred_cities?.join(', ')} />
          <DetailRow
            label="סוגי נכס"
            value={
              client.preferred_kinds?.length
                ? client.preferred_kinds.map((k) => PROPERTY_KIND_LABELS[k as PropertyKind] ?? k).join(', ')
                : '—'
            }
          />
          <DetailRow label="חדרים מינימום" value={client.min_rooms ?? '—'} />
          <DetailRow label={'שטח מינימום (מ"ר)'} value={client.min_area ?? '—'} />
          <div className="space-y-2 pt-2">
            <label className="text-sm font-medium">היקף חיפוש התאמות</label>
            <select
              aria-label="היקף חיפוש התאמות"
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm"
              value={matchScope}
              onChange={(e) => onMatchScopeChange(e.target.value as ClientListingSearchScope)}
            >
              {(Object.entries(CLIENT_LISTING_SEARCH_SCOPE_LABELS) as [ClientListingSearchScope, string][]).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
            <p className="text-meta text-xs text-muted-foreground">
              חיפוש ציבורי מציג רק מידע שאושר לפרסום במרקטפלייס.
            </p>
          </div>
          <div className="pt-3">
            <Button type="button" size="sm" variant="outline" onClick={onRefreshMatches}>
              חיפוש מחדש לפי העדפות
            </Button>
          </div>
        </PageSection>
      ) : null}

      {panel === 'offers' ? (
        <PageSection variant="plain" title="נכסים שהוצעו / מתאימים">
          <div className="mb-4 space-y-2">
            <label className="text-sm font-medium">היקף חיפוש</label>
            <select
              aria-label="היקף חיפוש התאמות"
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm"
              value={matchScope}
              onChange={(e) => onMatchScopeChange(e.target.value as ClientListingSearchScope)}
            >
              {(Object.entries(CLIENT_LISTING_SEARCH_SCOPE_LABELS) as [ClientListingSearchScope, string][]).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onRefreshMatches}>
              חיפוש מחדש לפי העדפות
            </Button>
          </div>
          {clientOffers.filter((o) => o.status === 'offered').length > 0 ? (
            <p className="text-meta mb-3 text-xs text-muted-foreground">
              {clientOffers.filter((o) => o.status === 'offered').length} נכסים סומנו כהוצעו ללקוח
            </p>
          ) : null}
          {clientMatchesLoading ? (
            <p className="text-sm text-muted-foreground">טוען התאמות…</p>
          ) : (
            <ClientPropertyMatchList
              matches={clientMatches}
              offers={clientOffers}
              clientName={client.full_name}
              onMarkOffered={onMarkListingOffered}
              onDismissOffer={onDismissOffer}
            />
          )}
        </PageSection>
      ) : null}

      {panel === 'agreements' ? (
        <PageSection variant="plain" title="הסכמי תיווך">
          {agreementsLoading ? (
            <p className="text-sm text-muted-foreground">טוען הסכמים…</p>
          ) : clientAgreements.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין הסכמי חתימה משויכים ללקוח זה.</p>
          ) : (
            <ul className="space-y-2">
              {clientAgreements.map((a) => {
                const pres = presentSigningLink(a);
                return (
                <li key={a.id} className="rounded-xl border border-border px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{a.property_description ?? a.property_title ?? 'הסכם תיווך'}</span>
                    <span className="text-xs text-muted-foreground">{pres.lifecycleLabel}</span>
                  </div>
                  {a.signed_at ? (
                    <p className="text-meta mt-1 text-xs">נחתם {formatBusinessDate(a.signed_at)}</p>
                  ) : null}
                  <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setManageAgreement(a)}>
                    ניהול הסכם
                  </Button>
                </li>
              );
              })}
            </ul>
          )}
        </PageSection>
      ) : null}

      {panel === 'links' ? (
        <PageSection variant="plain" title="לידים מקושרים">
          {leadsLoading ? (
            <p className="text-sm text-muted-foreground">טוען לידים…</p>
          ) : linkedLeads.length === 0 ? (
            <p className="text-sm text-muted-foreground">אין לידים שקושרו ללקוח זה.</p>
          ) : (
            <ul className="space-y-2">
              {linkedLeads.map((lead) => (
                <li key={lead.id}>
                  <button
                    type="button"
                    className="w-full rounded-xl border border-border px-3 py-2 text-start text-sm hover:bg-muted/40"
                    onClick={() => onOpenLead(lead)}
                  >
                    <span className="font-medium">{lead.full_name}</span>
                    {lead.property_title ? (
                      <span className="text-meta block text-xs">{lead.property_title}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PageSection>
      ) : null}

      {panel === 'overview' ? (
        <CrmLinkedTasks userId={userId} clientId={client.id} onOpenTask={onOpenTask} />
      ) : null}

      <SigningLinkManageModal
        open={Boolean(manageAgreement)}
        link={manageAgreement}
        onClose={() => setManageAgreement(null)}
        onSendEmail={(l) => emailSigningLink(l)}
        onEditAgreement={(l) => {
          setManageAgreement(null);
          openQuickAdd('agreement', {
            editSigningLinkId: l.id,
            propertyId: l.property_id ?? undefined,
          });
        }}
      />
    </div>
  );
}