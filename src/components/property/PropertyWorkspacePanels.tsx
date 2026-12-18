import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, FileSignature, FileText, Wrench } from 'lucide-react';
import { ForwardLinkText } from '../ui/ForwardLinkText';
import { Link, useNavigate } from 'react-router-dom';
import {
  agreementsFilterHref,
  leasesFilterHref,
  maintenanceUnitsHref,
  propertyUnitsFilterHref,
  tenantsFilterHref,
} from '../../lib/workspaceFilterParams';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useSigningLinks } from '../../hooks/useSigningLinks';
import { presentSigningLink } from '../../lib/signingLinkPresentation';
import { SigningLinkManageModal } from '../signing/SigningLinkManageModal';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import {
  formatShortDate,
  type ActivityItem,
  type WorkspaceAction,
  type WorkspaceSnapshot,
} from '../../lib/propertyWorkspace';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { leaseRentDisplayRow } from '../../lib/leaseRentDisplay';
import { sumDisplayRent } from '../../lib/rentVat';
import { WORK_ORDER_PRIORITY_LABELS, WORK_ORDER_STATUS_LABELS } from '../../lib/maintenance/workOrdersDemo';
import { usePropertyServiceRequests } from '../../hooks/usePropertyServiceRequests';
import { useVendorsList } from '../../hooks/useVendorsList';
import { useAuth } from '../../contexts/AuthContext';
import {
  createManagerServiceRequest,
  updateServiceRequest,
} from '../../lib/services/serviceRequestsService';
import { activeTenantMetric } from '../../lib/brokerMetrics';
import { formatCurrency } from '../../lib/utils';
import type { Lease, PropertyWithUnits, SigningLink, Tenant } from '../../types/domain';
import { TENANT_STATUS_LABELS } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { SectionHeading } from '../ui/SectionHeading';

export function AttentionList({
  actions,
  propertyId,
}: {
  actions: WorkspaceAction[];
  propertyId: string;
}) {
  const allClear = actions.length === 1 && actions[0]?.tone === 'success';

  return (
    <Card className={allClear ? 'border-success/35 bg-success/5' : 'border-warning/40 bg-warning/5'}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {allClear ? (
            <CheckCircle2 className="h-5 w-5 text-success" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-warning" />
          )}
          {allClear ? 'הנכס במצב תקין' : 'מה דורש טיפול בנכס'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {actions.map((action) => {
          if (action.tone === 'success') {
            return (
              <div key={action.id}>
                <p className="text-lg font-semibold">{action.title}</p>
                <p className="text-meta mt-0.5">{action.detail}</p>
              </div>
            );
          }
          const to =
            action.href ??
            (action.tab ? `/broker/properties/${propertyId}?tab=${action.tab}` : `/broker/properties/${propertyId}`);
          return (
            <Link
              key={action.id}
              to={to}
              className="flex items-start justify-between gap-4 rounded-2xl border border-border/90 bg-card/80 p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
            >
              <div>
                <p className="text-lg font-semibold">{action.title}</p>
                <p className="text-meta mt-0.5">{action.detail}</p>
              </div>
              <ForwardLinkText className="shrink-0 text-sm font-semibold text-primary">פתח</ForwardLinkText>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function OverviewFacts({
  property,
  tenants,
  leases,
  snapshot,
}: {
  property: PropertyWithUnits;
  tenants: Tenant[];
  leases: Lease[];
  snapshot: WorkspaceSnapshot;
}) {
  const { showIncludingVat, modeLabel } = useRentDisplay();
  const { openTenant } = useEntityDetail();
  const navigate = useNavigate();
  const tenantMetric = activeTenantMetric(tenants, leases, property.id);
  const current = tenants.filter((t) => t.status === 'active' || t.status === 'ending');
  const displayedRent = sumDisplayRent(
    snapshot.activeLeases.map((l) => leaseRentDisplayRow(l)),
    showIncludingVat,
  );
  const preview = current.slice(0, 6);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>סקירה כללית</CardTitle>
          <Link to={`/broker/properties/${property.id}?tab=units`} className="text-sm text-primary hover:underline">
            <ForwardLinkText>כל היחידות</ForwardLinkText>
          </Link>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-meta">תפוסה</dt>
              <dd className="text-value text-2xl">{snapshot.occupancyPercent}%</dd>
            </div>
            <div>
              <dt className="text-meta">יחידות תפוסות</dt>
              <dd className="text-value text-2xl">
                <Link
                  to={propertyUnitsFilterHref(property.id, 'occupied')}
                  className="hover:text-primary hover:underline"
                >
                  {property.occupiedUnits}/{property.totalUnits}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-meta">שוכרים עם חוזה פעיל</dt>
              <dd className="text-lg font-semibold">
                <Link
                  to={tenantsFilterHref({ propertyId: property.id, filter: 'active' })}
                  className="hover:text-primary hover:underline"
                >
                  {tenantMetric.withActiveLease}
                </Link>
              </dd>
              {tenantMetric.mismatch ? (
                <p className="text-meta mt-0.5 text-xs">
                  רשומות CRM פעילות: {tenantMetric.recordsActiveOrEnding} (ייתכן שוכר ללא חוזה פעיל)
                </p>
              ) : null}
            </div>
            <div>
              <dt className="text-meta">חוזים פעילים</dt>
              <dd className="text-lg font-semibold">
                <Link
                  to={leasesFilterHref({ propertyId: property.id, filter: 'active' })}
                  className="hover:text-primary hover:underline"
                >
                  {snapshot.activeLeases.length}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-meta">שכ&quot;ד חודשי ({modeLabel})</dt>
              <dd className="text-lg font-semibold">{formatCurrency(displayedRent)}</dd>
            </div>
            <div>
              <dt className="text-meta">חוזים לטיפול (סיום בטווח 90 יום, כולל פגי תוקף)</dt>
              <dd className="text-lg font-semibold">
                <Link
                  to={leasesFilterHref({ propertyId: property.id, filter: 'renewal' })}
                  className="hover:text-primary hover:underline"
                >
                  {snapshot.leasesNeedingRenewal.length}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-meta">מסמכים לחתימה</dt>
              <dd className="text-lg font-semibold">
                <Link to={agreementsFilterHref({ propertyId: property.id })} className="hover:text-primary hover:underline">
                  {snapshot.signedAgreements.length} חתומים · {snapshot.unsignedAgreements.length} ממתינים
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-meta">יחידות בתחזוקה</dt>
              <dd className="text-lg font-semibold">
                <Link
                  to={propertyUnitsFilterHref(property.id, 'maintenance')}
                  className="hover:text-primary hover:underline"
                >
                  {snapshot.maintenanceUnits}
                </Link>
              </dd>
            </div>
          </dl>
          <p className="text-meta mt-4 border-t border-border/60 pt-4">
            {property.address}, {property.city}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>שוכרים פעילים</CardTitle>
          <Link to={`/broker/properties/${property.id}?tab=tenants`} className="text-sm text-primary hover:underline">
            <ForwardLinkText>כל השוכרים</ForwardLinkText>
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {preview.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="אין שוכרים פעילים"
              description="הוסיפו שוכר וחוזה כדי לנהל את הנכס."
              actionLabel="לשוכרים"
              onAction={() => navigate(`/broker/properties/${property.id}?tab=tenants`)}
              className="py-4"
            />
          ) : (
            preview.map((tenant) => (
              <button
                key={tenant.id}
                type="button"
                onClick={() => openTenant(tenant)}
                className="flex w-full items-start justify-between rounded-xl border border-border p-3 text-start transition-colors hover:border-primary/40 hover:bg-muted/20"
              >
                <div>
                  <p className="font-medium">{tenant.full_name}</p>
                  <p className="text-meta">
                    {tenant.tenant_type === 'company' ? tenant.company_name ?? 'חברה' : 'שוכר פרטי'}
                    {tenant.unit_number ? ` · יח׳ ${tenant.unit_number}` : ''}
                  </p>
                </div>
                <Badge variant={tenant.status === 'active' ? 'success' : 'warning'}>
                  {TENANT_STATUS_LABELS[tenant.status]}
                </Badge>
              </button>
            ))
          )}
          {current.length > preview.length && (
            <p className="text-meta text-center">+{current.length - preview.length} שוכרים נוספים</p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>תשלומים</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {snapshot.nextPayment ? (
            <>
              <div>
                <p className="text-value">{formatCurrency(snapshot.nextPayment.amount)}</p>
                <p className="text-meta">
                  {snapshot.nextPayment.tenant_name} · עד {formatShortDate(snapshot.nextPayment.due_date)}
                </p>
                <Badge
                  className="mt-2"
                  variant={snapshot.nextPayment.status === 'overdue' ? 'warning' : 'primary'}
                >
                  {snapshot.nextPayment.status === 'overdue' ? 'באיחור' : 'ממתין'}
                </Badge>
              </div>
              <Link to={`/broker/payments?property=${property.id}`} className="text-sm text-primary hover:underline">
                <ForwardLinkText>לכל התשלומים</ForwardLinkText>
              </Link>
            </>
          ) : (
            <>
              <EmptyState
                icon={CheckCircle2}
                title="אין תשלום ממתין"
                description="כשתיווצר חיוב — הוא יופיע כאן."
                className="py-4 sm:flex-1"
              />
              <Link to={`/broker/payments?property=${property.id}`} className="text-sm text-primary hover:underline">
                <ForwardLinkText>לכל התשלומים</ForwardLinkText>
              </Link>
            </>
          )}
          {snapshot.overduePayments.length > 0 && (
            <p className="text-sm text-warning sm:w-full">
              {snapshot.overduePayments.length} תשלומים באיחור —{' '}
              <Link to={`/broker/payments?property=${property.id}`} className="font-semibold underline">
                לטיפול
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AgreementsPanel({ links, propertyId }: { links: SigningLink[]; propertyId: string }) {
  const { openQuickAdd } = useQuickAdd();
  const { emailSigningLink } = useSigningLinks();
  const [manageLink, setManageLink] = useState<SigningLink | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToken = (token: string, id: string) => {
    void navigator.clipboard.writeText(`${window.location.origin}/sign/${token}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      <SectionHeading
        title="מסמכים לחתימה"
        description="קישורי חתימה דיגיטליים המשויכים לנכס זה בלבד. לעסקי תיווך רחבים השתמשו ב«הסכמי תיווך וחתימות» בניהול CRM."
        action={
          <Button size="sm" onClick={() => openQuickAdd('agreement', { propertyId })}>
            הסכם חדש
          </Button>
        }
      />
      {links.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="אין מסמכים לחתימה"
          description="השתמשו בכפתור «הסכם חדש» למעלה ליצירת קישור חתימה דיגיטלי."
        />
      ) : (
        links.map((link) => {
          const p = presentSigningLink(link);
          return (
            <Card key={link.id}>
              <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{link.document_title ?? link.client_name}</p>
                  <p className="text-meta">{p.lifecycleLabel}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setManageLink(link)}>
                    ניהול הסכם
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => copyToken(link.token, link.id)}
                  >
                    <Copy className="h-4 w-4" />
                    {copiedId === link.id ? 'הועתק' : 'העתק קישור'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
      <SigningLinkManageModal
        open={Boolean(manageLink)}
        link={manageLink}
        onClose={() => setManageLink(null)}
        onSendEmail={(l) => emailSigningLink(l)}
        onEditAgreement={(l) => {
          setManageLink(null);
          openQuickAdd('agreement', { editSigningLinkId: l.id, propertyId });
        }}
      />
    </div>
  );
}

export function ActivityPanel({ items }: { items: ActivityItem[] }) {
  return (
    <div className="space-y-4">
      <SectionHeading title="פעילות אחרונה" description="חוזים, תשלומים והסכמים — לפי תאריך." />
      {items.length === 0 ? (
        <EmptyState icon={FileText} title="אין פעילות" description="פעולות בנכס יופיעו כאן." />
      ) : (
        <ul className="space-y-2">
          {items.slice(0, 20).map((item) => (
            <li key={item.id} className="rounded-xl border border-border px-4 py-3">
              <p className="font-medium">{item.title}</p>
              {item.detail && <p className="text-meta">{item.detail}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MaintenancePanel({ count, propertyId }: { count: number; propertyId: string }) {
  const { orders: workOrders, source, loading, error, reload } = usePropertyServiceRequests(propertyId);
  const { user } = useAuth();
  const { vendors } = useVendorsList(user?.id);
  const [notes, setNotes] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const openOrders = workOrders.filter((o) => o.status !== 'done').length;
  const isDemoSource = source === 'dev';

  async function openRequest() {
    if (!user?.id || !notes.trim()) return;
    setActionError(null);
    try {
      await createManagerServiceRequest({
        userId: user.id,
        propertyId,
        notes,
        vendorId: vendorId || null,
      });
      setNotes('');
      setVendorId('');
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'פתיחת הקריאה נכשלה');
    }
  }

  async function markDone(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await updateServiceRequest({ id, status: 'done' });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'עדכון הסטטוס נכשל');
    } finally {
      setBusyId(null);
    }
  }

  async function assignVendor(id: string, nextVendorId: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await updateServiceRequest({ id, vendorId: nextVendorId || null });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'שיוך הספק נכשל');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" data-testid="maintenance-panel">
      <StatCardGrid className="sm:grid-cols-2">
        <StatCard
          label="יחידות בתחזוקה"
          value={count}
          icon={Wrench}
          color="#f59e0b"
          to={maintenanceUnitsHref(propertyId)}
        />
        <StatCard
          label={isDemoSource ? 'קריאות פתוחות (דמו)' : 'קריאות פתוחות'}
          value={openOrders}
          subtitle={isDemoSource ? 'נתוני תרגול מקומיים' : loading ? 'טוען…' : 'ממסד נתונים'}
          icon={Wrench}
          color="#64748b"
          to="/broker/vendors"
        />
      </StatCardGrid>
      <SectionHeading
        title="תחזוקה"
        description={
          isDemoSource
            ? 'יחידות במצב תחזוקה וקריאות שירות (MVP דמו).'
            : 'יחידות במצב תחזוקה וקריאות שירות מהמערכת.'
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={maintenanceUnitsHref(propertyId)}>
              <Button size="sm" variant="outline">
                <Wrench className="h-4 w-4" />
                יחידות בתחזוקה
              </Button>
            </Link>
            <Link to="/broker/vendors">
              <Button size="sm" variant="outline">
                ספקים
              </Button>
            </Link>
          </div>
        }
      />
      {error ? (
        <p className="text-sm text-destructive">לא ניתן לטעון קריאות שירות. {error}</p>
      ) : null}
      {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
      {!isDemoSource ? (
        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-[1fr_12rem_auto]">
            <input
              className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
              placeholder="תיאור קריאת שירות חדשה"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <select
              className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              aria-label="שיוך ספק"
            >
              <option value="">ללא ספק</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.name}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" disabled={!notes.trim()} onClick={() => void openRequest()}>
              פתיחת קריאה
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {workOrders.length > 0 ? (
        <ul className="space-y-2">
          {workOrders.map((order) => (
            <li
              key={order.id}
              className="flex flex-col gap-2 rounded-xl border border-border/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium">{order.title}</p>
                <p className="text-meta text-sm">
                  {order.unitLabel}
                  {order.vendorName ? ` · ${order.vendorName}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{WORK_ORDER_STATUS_LABELS[order.status]}</Badge>
                <Badge variant={order.priority === 'urgent' ? 'destructive' : 'outline'}>
                  {WORK_ORDER_PRIORITY_LABELS[order.priority]}
                </Badge>
                {!isDemoSource && order.status !== 'done' ? (
                  <>
                    <select
                      className="min-h-9 rounded-lg border border-border bg-background px-2 text-xs"
                      value=""
                      disabled={busyId === order.id}
                      onChange={(e) => void assignVendor(order.id, e.target.value)}
                      aria-label="שיוך ספק לקריאה"
                    >
                      <option value="">שייך ספק</option>
                      {vendors.map((vendor) => (
                        <option key={vendor.id} value={vendor.id}>
                          {vendor.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === order.id}
                      onClick={() => void markDone(order.id)}
                    >
                      סמן כטופל
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-meta text-sm">
          {loading ? 'טוען קריאות שירות…' : 'אין קריאות שירות לנכס זה.'}
        </p>
      )}
      {count === 0 ? (
        <EmptyState icon={Wrench} title="אין יחידות בתחזוקה" description="כל היחידות זמינות או תפוסות." />
      ) : (
        <Card className="transition-colors hover:border-primary/40">
          <CardContent className="py-6">
            <Link to={maintenanceUnitsHref(propertyId)} className="block hover:text-primary">
              <p className="text-value">{count}</p>
              <p className="text-meta">יחידות דורשות טיפול — לחצו לרשימה מסוננת.</p>
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
