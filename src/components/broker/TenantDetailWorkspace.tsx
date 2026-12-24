import { CreditCard, MessageCircle, NotebookPen, Pencil, Phone, Send, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { enrichLeasesWithUnitMonthlyRent, leaseRentDisplayAmount } from '../../lib/leaseRentDisplay';
import { businessTodayYmd, formatBusinessDate } from '../../lib/datetimeIl';
import { formatCurrency } from '../../lib/utils';
import type { Lease, Payment, Tenant } from '../../types/domain';
import {
  PAYMENT_STATUS_LABELS,
  TENANT_STATUS_LABELS,
  TENANT_TYPE_LABELS,
} from '../../types/domain';
import { TenantDocumentsChecklist } from '../property/TenantDocumentsChecklist';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DetailRow, DetailSection } from '../ui/DetailPanel';
import { Tabs } from '../ui/Tabs';
import { NavLinkButton } from './NavLinkButton';
import { TenantMessageModal } from './TenantMessageModal';
import { TenantShareCardModal } from './TenantShareCardModal';
import type { TenantMessageRecipient } from '../../lib/tenantMessaging';
import {
  isFinanceLedgerReadEnabled,
  isTenantMessagingProductEnabled,
  isTenantSecureShareEnabled,
  isTenantSharePrintEnabled,
} from '../../lib/productCapabilities';
import { createTenantCardShare } from '../../lib/services/tenantCardShareService';
import { useToast } from '../../contexts/ToastContext';
import { TenantFinancePanel } from '../finance/TenantFinancePanel';
import { LeaseContractInsights } from './LeaseContractInsights';
import { RentalHistoryPanel } from './RentalHistoryPanel';
import { KpiSection } from '../dashboard/KpiSection';
import { StatCard } from '../dashboard/StatCard';

function formatDate(date: string) {
  return formatBusinessDate(date);
}

function tenantPrimaryName(t: Tenant): string {
  if (t.tenant_type === 'company' && t.company_name?.trim()) return t.company_name.trim();
  return t.full_name;
}

function whatsAppHref(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9) return null;
  const normalized = digits.startsWith('972') ? digits : `972${digits.replace(/^0/, '')}`;
  return `https://wa.me/${normalized}`;
}

function unitLabel(unitNumber?: string, unitName?: string): string {
  if (unitNumber && unitName) return `יח׳ ${unitNumber} · ${unitName}`;
  if (unitNumber) return `יח׳ ${unitNumber}`;
  return unitName ?? '—';
}

type TenantDetailWorkspaceProps = {
  tenant: Tenant;
  leases: Lease[];
  payments: Payment[];
  propertyAddress?: string;
  unitNames: Record<string, string>;
  managerId?: string;
  onEdit: () => void;
  onOpenUnit: (propertyId: string, unitId: string) => void;
  onOpenPayment: (payment: Payment) => void;
  propertyLink: (propertyId: string, label?: string) => React.ReactNode;
  paymentsListHref: string;
  onNavigatePayments: () => void;
  propertyId?: string;
  propertyTitles?: Record<string, string>;
};

export function TenantDetailWorkspace({
  tenant,
  leases,
  payments,
  propertyAddress,
  unitNames,
  managerId,
  onEdit,
  onOpenUnit,
  onOpenPayment,
  propertyLink,
  paymentsListHref,
  onNavigatePayments,
  propertyId,
  propertyTitles = {},
}: TenantDetailWorkspaceProps) {
  const { toast } = useToast();
  const messagingEnabled = isTenantMessagingProductEnabled();
  const secureShareEnabled = isTenantSecureShareEnabled();
  const sharePrintEnabled = isTenantSharePrintEnabled();
  const financeLedgerReadable = isFinanceLedgerReadEnabled();
  const { formatLeaseRent, leaseRentCaption, modeLabel, showIncludingVat } = useRentDisplay();
  const [tab, setTab] = useState('overview');
  const [messageOpen, setMessageOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const wa = whatsAppHref(tenant.phone);

  const messageRecipients: TenantMessageRecipient[] = [
    {
      tenantId: tenant.id,
      tenantName: tenantPrimaryName(tenant),
      email: tenant.email,
      phone: tenant.phone,
    },
  ];

  const enrichedLeases = useMemo(() => {
    const units = leases
      .filter((l) => l.unit_id && l.unit_monthly_rent != null)
      .map((l) => ({ id: l.unit_id!, monthly_rent: l.unit_monthly_rent! }));
    return enrichLeasesWithUnitMonthlyRent(leases, units);
  }, [leases]);

  const overdue = payments.filter((p) => p.status === 'overdue');
  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const activeLeases = enrichedLeases.filter((l) => l.is_active);
  const monthlyTotal = enrichedLeases.reduce(
    (sum, l) => sum + leaseRentDisplayAmount(l, showIncludingVat),
    0,
  );

  const tabs = [
    { id: 'overview', label: 'סקירה' },
    { id: 'leases', label: 'חוזים', count: leases.length },
    { id: 'payments', label: 'תשלומים', count: payments.length },
    ...(financeLedgerReadable ? [{ id: 'finance', label: 'כספים' }] : []),
    { id: 'documents', label: 'מסמכים' },
    { id: 'notes', label: 'הערות' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border/90 bg-muted/15 p-4">
        <div>
          <h3 className="text-xl font-bold">{tenantPrimaryName(tenant)}</h3>
          <p className="text-meta mt-1 flex flex-wrap items-center gap-2 text-sm">
            {tenant.tenant_type ? TENANT_TYPE_LABELS[tenant.tenant_type] : 'שוכר'}
            <Badge variant="outline">{TENANT_STATUS_LABELS[tenant.status]}</Badge>
          </p>
          {monthlyTotal > 0 && (
            <p className="mt-2 text-lg font-semibold text-primary">
              {formatCurrency(monthlyTotal)}
              <span className="text-meta ms-2 text-sm font-normal">דמי שכירות חוזיים ({modeLabel})</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {tenant.phone && (
            <a
              href={`tel:${tenant.phone}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-muted"
            >
              <Phone className="h-4 w-4" />
              התקשרות
            </a>
          )}
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-muted"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          )}
          {messagingEnabled ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setMessageOpen(true)}>
              <Send className="h-4 w-4" />
              הודעה לשוכר
            </Button>
          ) : null}
          {sharePrintEnabled || secureShareEnabled ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setShareOpen(true)}>
              <Share2 className="h-4 w-4" />
              שיתוף כרטיס
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
            עריכה
          </Button>
        </div>
      </div>

      {messagingEnabled ? (
        <TenantMessageModal
          open={messageOpen}
          onClose={() => setMessageOpen(false)}
          propertyId={propertyId}
          recipients={messageRecipients}
        />
      ) : null}
      <TenantShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        tenant={tenant}
        leases={enrichedLeases}
        propertyTitles={propertyTitles}
        onInternalShare={
          secureShareEnabled
            ? async ({ sections, recipientEmail }) => {
                try {
                  await createTenantCardShare({
                    tenantId: tenant.id,
                    sections,
                    recipientEmail,
                  });
                  toast({ variant: 'success', title: 'נוצר שיתוף פנימי למשתמש רשום' });
                } catch {
                  toast({ variant: 'error', title: 'שיתוף פנימי נכשל — ודאו שהנמען רשום במערכת' });
                }
              }
            : undefined
        }
      />

      <KpiSection>
        <StatCard
          label="חוזים פעילים"
          value={activeLeases.length}
          icon={NotebookPen}
          color="#3b82f6"
          onClick={() => setTab('leases')}
        />
        <StatCard
          label="תשלומים ממתינים"
          value={pendingPayments.length}
          icon={CreditCard}
          color="#8b5cf6"
          onClick={() => setTab('payments')}
        />
        <StatCard
          label="באיחור"
          value={overdue.length}
          icon={CreditCard}
          color="#ef4444"
          onClick={() => setTab('payments')}
        />
        <StatCard
          label="דמי שכירות חודשיים (₪)"
          value={monthlyTotal > 0 ? Math.round(monthlyTotal) : 0}
          icon={CreditCard}
          color="#10b981"
          onClick={() => setTab('leases')}
        />
      </KpiSection>

      <Tabs tabs={tabs} active={tab} onChange={setTab} variant="embedded" />

      {tab === 'overview' && (
        <>
          <DetailSection title="פרטי קשר">
            <DetailRow
              label="טלפון"
              value={
                tenant.phone ? (
                  <a href={`tel:${tenant.phone}`} className="text-primary hover:underline">
                    {tenant.phone}
                  </a>
                ) : (
                  '—'
                )
              }
            />
            <DetailRow
              label="אימייל"
              value={
                tenant.email ? (
                  <a href={`mailto:${tenant.email}`} className="text-primary hover:underline">
                    {tenant.email}
                  </a>
                ) : (
                  '—'
                )
              }
            />
            <DetailRow label="כתובת נכס" value={propertyAddress ?? '—'} />
            {tenant.id_number && <DetailRow label="מזהה" value={tenant.id_number} />}
            {overdue.length > 0 && (
              <DetailRow
                label="חוב פתוח"
                value={
                  <span className="font-semibold text-destructive">
                    {formatCurrency(overdue.reduce((s, p) => s + p.amount, 0))} ({overdue.length}{' '}
                    תשלומים)
                  </span>
                }
              />
            )}
          </DetailSection>
          <DetailSection title="סיכום חוזים" className="mt-4">
            <DetailRow label="חוזים פעילים" value={String(enrichedLeases.length)} />
            <DetailRow
              label="יחידות"
              value={enrichedLeases
                .map((l) => (l.unit_number ? `יח׳ ${l.unit_number}` : '—'))
                .join(' · ') || '—'}
            />
          </DetailSection>
          <div className="mt-4">
            <RentalHistoryPanel
              scope={{ tenantId: tenant.id, propertyId }}
              title="חוזים קודמים, נוכחיים ועתידיים"
            />
          </div>
        </>
      )}

      {tab === 'leases' && (
        <DetailSection title={`היסטוריית חוזים (${leases.length})`}>
          <LeaseContractInsights leases={leases} annexLeaseId={tenant.lease_id} />
          {leases.length === 0 ? (
            <p className="text-meta text-sm">אין חוזים רשומים.</p>
          ) : (
            [...enrichedLeases]
              .sort((a, b) => b.start_date.localeCompare(a.start_date))
              .map((lease) => (
              <div key={lease.id} className="mb-3 rounded-xl border border-border/80 bg-card/50 p-3 last:mb-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant={lease.is_active ? 'success' : 'outline'}>
                    {lease.start_date > businessTodayYmd()
                      ? 'עתידי'
                      : lease.is_active && lease.end_date < businessTodayYmd()
                        ? 'פג ועדיין פתוח'
                        : lease.is_active
                          ? 'פעיל'
                          : 'הסתיים / הוחלף'}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(lease.start_date)} — {formatDate(lease.end_date)}
                  </span>
                </div>
                <DetailRow
                  label="נכס"
                  value={propertyLink(lease.property_id, lease.property_title ?? tenant.property_title)}
                />
                <DetailRow
                  label="יחידה"
                  value={
                    lease.unit_id ? (
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => onOpenUnit(lease.property_id, lease.unit_id!)}
                      >
                        {unitLabel(lease.unit_number, lease.unit_id ? unitNames[lease.unit_id] : undefined)}
                      </button>
                    ) : (
                      lease.unit_number ?? '—'
                    )
                  }
                />
                <DetailRow
                  label="תקופה"
                  value={`${formatDate(lease.start_date)} – ${formatDate(lease.end_date)}`}
                />
                <DetailRow
                  label={`דמי שכירות (${modeLabel})`}
                  value={
                    <div>
                      <span className="text-primary">{formatLeaseRent(lease)}</span>
                      {leaseRentCaption(lease) ? (
                        <p className="text-meta mt-0.5 text-xs">{leaseRentCaption(lease)}</p>
                      ) : null}
                    </div>
                  }
                />
              </div>
            ))
          )}
        </DetailSection>
      )}

      {tab === 'payments' && (
        <DetailSection title={`תשלומים (${payments.length})`}>
          {payments.length === 0 ? (
            <p className="text-meta text-sm">אין תשלומים רשומים.</p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {payments.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm hover:bg-muted/30"
                    onClick={() => onOpenPayment(p)}
                  >
                    <span>{formatDate(p.due_date)}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{formatCurrency(p.amount)}</span>
                      <Badge variant="outline">{PAYMENT_STATUS_LABELS[p.status]}</Badge>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <NavLinkButton
            to={paymentsListHref}
            onNavigate={onNavigatePayments}
            variant="ghost"
            className="mt-3 w-full justify-center"
          >
            <CreditCard className="h-4 w-4" />
            כל תשלומי השוכר
          </NavLinkButton>
        </DetailSection>
      )}

      {tab === 'finance' && financeLedgerReadable && (
        <TenantFinancePanel tenantId={tenant.id} managerId={managerId} leases={leases} />
      )}

      {tab === 'documents' && (
        <TenantDocumentsChecklist tenant={tenant} managerId={managerId} />
      )}

      {tab === 'leases' ? (
        <RentalHistoryPanel scope={{ tenantId: tenant.id, propertyId }} title="חוזים קודמים, נוכחיים ועתידיים" />
      ) : null}

      {tab === 'notes' && (
        <DetailSection title="הערות ותיעוד">
          {tenant.notes?.trim() ? (
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border/80 bg-muted/20 p-3 text-sm leading-relaxed">
              {tenant.notes}
            </pre>
          ) : (
            <p className="text-meta flex items-center gap-2 text-sm">
              <NotebookPen className="h-4 w-4" />
              אין הערות. הוסיפו הערות דרך «עריכה».
            </p>
          )}
        </DetailSection>
      )}
    </div>
  );
}