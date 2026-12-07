import { Building2, CreditCard, Home, Pencil, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useEntityDetail } from '../../contexts/EntityDetailContext';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import { tenantPaymentsHref, unitDetailHref } from '../../lib/propertyNav';
import { unitShowsTenant } from '../../lib/unitOccupancy';
import { prepareTenantsForUnitPicker } from '../../lib/tenantPicker';
import {
  attachTenantToUnit,
  fetchLeases,
  fetchPayments,
  fetchProperty,
  fetchTenants,
  fetchTenantsForProperties,
  updatePayment,
  updateUnit,
} from '../../lib/services';
import { useAuth } from '../../contexts/AuthContext';
import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { enrichLeasesWithUnitMonthlyRent, leaseRentTermsForDisplay } from '../../lib/leaseRentDisplay';
import { rentAmountCaption, unitRentTermsWithoutLease } from '../../lib/rentVat';
import { formatCurrency } from '../../lib/utils';
import type { Lease, Payment, PaymentMethod, Tenant } from '../../types/domain';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  TENANT_STATUS_LABELS,
  TENANT_TYPE_LABELS,
  UNIT_STATUS_LABELS,
} from '../../types/domain';
import { TenantDocumentsChecklist } from '../property/TenantDocumentsChecklist';
import { UnitFormModal } from '../property/UnitFormModal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DetailPanel, DetailRow, DetailSection } from '../ui/DetailPanel';
import { Modal } from '../ui/Modal';
import { NavLinkButton } from './NavLinkButton';
import { PaymentFormModal } from './PaymentFormModal';
import { TenantEditModal } from './TenantEditModal';

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('he-IL');
}

function tenantPrimaryName(t: Tenant): string {
  if (t.tenant_type === 'company' && t.company_name?.trim()) return t.company_name.trim();
  return t.full_name;
}

function unitLabel(unitNumber?: string, unitName?: string): string {
  if (unitNumber && unitName) return `יח׳ ${unitNumber} · ${unitName}`;
  if (unitNumber) return `יח׳ ${unitNumber}`;
  return unitName ?? '—';
}

type EditKind = 'unit' | 'tenant' | 'lease' | 'payment';

export function EntityDetailModal() {
  const {
    view,
    loading,
    close,
    refreshView,
    openTenantById,
    openUnitById,
    openPayment,
  } = useEntityDetail();
  const { user } = useAuth();
  const { formatLeaseRent, leaseRentCaption, formatRent, modeLabel, showIncludingVat } =
    useRentDisplay();
  const [tenantLeases, setTenantLeases] = useState<Lease[]>([]);
  const [unitActiveLease, setUnitActiveLease] = useState<Lease | undefined>();
  const [unitNames, setUnitNames] = useState<Record<string, string>>({});
  const [propertyAddress, setPropertyAddress] = useState<string | undefined>();
  const [tenantPayments, setTenantPayments] = useState<Payment[]>([]);
  const [editKind, setEditKind] = useState<EditKind | null>(null);
  const [unitPickerTenants, setUnitPickerTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    if (editKind !== 'unit' || !user?.id) {
      setUnitPickerTenants([]);
      return;
    }
    const propertyId = view?.kind === 'unit' ? view.data.property_id : undefined;
    if (!propertyId) {
      void fetchTenants(user.id).then((all) => setUnitPickerTenants(prepareTenantsForUnitPicker(all)));
      return;
    }
    void Promise.all([fetchTenantsForProperties([propertyId], user.id), fetchTenants(user.id)]).then(
      ([scoped, all]) => setUnitPickerTenants(prepareTenantsForUnitPicker([...scoped, ...all])),
    );
  }, [editKind, user?.id, view]);

  useEffect(() => {
    if (view?.kind !== 'unit' || !user?.id) {
      setUnitActiveLease(undefined);
      return;
    }
    const unitId = view.data.id;
    let cancelled = false;
    void (async () => {
      const allLeases = await fetchLeases(user.id);
      const active = allLeases.find((l) => l.unit_id === unitId && l.is_active);
      if (!cancelled) setUnitActiveLease(active);
    })();
    return () => {
      cancelled = true;
    };
  }, [view, user?.id]);

  useEffect(() => {
    if (view?.kind !== 'tenant') {
      setTenantLeases([]);
      setUnitNames({});
      setPropertyAddress(undefined);
      setTenantPayments([]);
      return;
    }
    const tenant = view.data;
    let cancelled = false;
    void (async () => {
      const allLeases = await fetchLeases(user?.id);
      let mine = allLeases.filter((l) => l.tenant_id === tenant.id && l.is_active);

      const allPayments = await fetchPayments();
      const leaseIds = new Set(mine.map((l) => l.id));
      const paymentsForTenant = allPayments.filter((p) => p.lease_id && leaseIds.has(p.lease_id));

      const propertyId = tenant.property_id ?? mine[0]?.property_id;
      if (propertyId) {
        const property = await fetchProperty(propertyId);
        if (!cancelled && property) {
          mine = enrichLeasesWithUnitMonthlyRent(mine, property.units);
          setPropertyAddress(`${property.address}, ${property.city}`);
          const names: Record<string, string> = {};
          for (const u of property.units) {
            if (u.unit_name) names[u.id] = u.unit_name;
          }
          setUnitNames(names);
        }
      }

      if (!cancelled) {
        setTenantLeases(mine);
        setTenantPayments(paymentsForTenant);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [view, user?.id]);

  useEffect(() => {
    setEditKind(null);
  }, [view?.kind, view?.data]);

  if (!view && !loading) return null;

  const titles = {
    unit: 'פרטי יחידה',
    tenant: 'פרטי שוכר',
    lease: 'פרטי שוכר',
    payment: 'פרטי תשלום',
  };

  const navigateAway = () => close();

  const editButton = view ? (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={() => setEditKind(view.kind === 'tenant' ? 'tenant' : view.kind)}
    >
      <Pencil className="h-4 w-4" />
      עריכה
    </Button>
  ) : null;

  const propertyLink = (propertyId: string, label?: string) => (
    <Link
      to={`/broker/properties/${propertyId}`}
      className="text-primary hover:underline"
      onClick={navigateAway}
    >
      {label ?? 'דף נכס'}
    </Link>
  );

  const unitLink = (propertyId: string, unitId: string, label?: string) => (
    <Link
      to={unitDetailHref(propertyId, unitId)}
      className="text-primary hover:underline"
      onClick={navigateAway}
    >
      {label ?? 'יחידה'}
    </Link>
  );

  return (
    <>
      <Modal
        open={Boolean(view) || loading}
        onClose={close}
        title={view ? titles[view.kind] : 'טוען...'}
        size="xl"
        closeOnBackdrop={false}
      >
        {loading && !view ? (
          <div className="flex justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : null}

        {view?.kind === 'unit' && (
          <DetailPanel
            actions={
              <>
                {unitShowsTenant(view.data) && view.data.tenant_id && (
                  <Button type="button" size="sm" variant="outline" onClick={() => openTenantById(view.data.tenant_id!)}>
                    <User className="h-4 w-4" />
                    שוכר
                  </Button>
                )}
                {unitShowsTenant(view.data) && view.data.tenant_id && (
                  <NavLinkButton
                    to={tenantPaymentsHref(view.data.tenant_id, view.data.property_id)}
                    onNavigate={navigateAway}
                  >
                    <CreditCard className="h-4 w-4" />
                    תשלומים
                  </NavLinkButton>
                )}
                {editButton}
              </>
            }
          >
            <DetailRow label="מספר יחידה" value={view.data.unit_number} />
            <DetailRow label="שם יחידה" value={view.data.unit_name ?? '—'} />
            <DetailRow label="נכס" value={propertyLink(view.data.property_id, view.data.propertyTitle)} />
            <DetailRow label="שטח" value={view.data.area_sqm ? `${view.data.area_sqm} מ"ר` : '—'} />
            <DetailRow
              label={`שכ״ד חודשי (${unitActiveLease ? modeLabel : 'ללא חוזה פעיל'})`}
              value={
                view.data.monthly_rent ? (
                  <span className="space-y-1 text-primary">
                    <span>
                      {formatRent(
                        unitActiveLease?.monthly_rent ?? view.data.monthly_rent,
                        unitActiveLease
                          ? leaseRentTermsForDisplay(unitActiveLease, view.data.monthly_rent)
                          : unitRentTermsWithoutLease(),
                      )}
                    </span>
                    {rentAmountCaption(
                      unitActiveLease
                        ? leaseRentTermsForDisplay(unitActiveLease, view.data.monthly_rent)
                        : unitRentTermsWithoutLease(),
                      showIncludingVat,
                    ) && (
                      <span className="block text-xs font-normal text-warning">
                        {rentAmountCaption(
                          unitActiveLease
                            ? leaseRentTermsForDisplay(unitActiveLease, view.data.monthly_rent)
                            : unitRentTermsWithoutLease(),
                          showIncludingVat,
                        )}
                      </span>
                    )}
                  </span>
                ) : (
                  '—'
                )
              }
            />
            <DetailRow
              label="סטטוס"
              value={<Badge variant="outline">{UNIT_STATUS_LABELS[view.data.unit_status]}</Badge>}
            />
            <DetailRow
              label="שוכר"
              value={
                unitShowsTenant(view.data) && view.data.tenant_id && view.data.tenant_name ? (
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => openTenantById(view.data.tenant_id!)}
                  >
                    {view.data.tenant_name}
                  </button>
                ) : (
                  '—'
                )
              }
            />
          </DetailPanel>
        )}

        {view?.kind === 'tenant' && (
          <DetailPanel
            actions={
              <>
                {view.data.id && (
                  <NavLinkButton
                    to={tenantPaymentsHref(view.data.id, view.data.property_id)}
                    onNavigate={navigateAway}
                  >
                    <CreditCard className="h-4 w-4" />
                    תשלומים
                  </NavLinkButton>
                )}
                {editButton}
              </>
            }
          >
            <DetailSection title="פרטי שוכר">
              <DetailRow
                label="סוג"
                value={view.data.tenant_type ? TENANT_TYPE_LABELS[view.data.tenant_type] : '—'}
              />
              <DetailRow label="שם" value={tenantPrimaryName(view.data)} />
              {view.data.tenant_type === 'company' && view.data.contact_name && (
                <DetailRow label="איש קשר" value={view.data.contact_name} />
              )}
              {view.data.id_number && <DetailRow label="מזהה (ח.פ / ת.ז.)" value={view.data.id_number} />}
              <DetailRow
                label="טלפון"
                value={
                  view.data.phone ? (
                    <a href={`tel:${view.data.phone}`} className="text-primary hover:underline">
                      {view.data.phone}
                    </a>
                  ) : (
                    '—'
                  )
                }
              />
              <DetailRow
                label="אימייל"
                value={
                  view.data.email ? (
                    <a href={`mailto:${view.data.email}`} className="text-primary hover:underline">
                      {view.data.email}
                    </a>
                  ) : (
                    '—'
                  )
                }
              />
              <DetailRow label="כתובת" value={propertyAddress ?? '—'} />
              <DetailRow
                label="סטטוס"
                value={<Badge variant="outline">{TENANT_STATUS_LABELS[view.data.status]}</Badge>}
              />
            </DetailSection>

            <DetailSection title={`חוזים ויחידות (${tenantLeases.length})`} className="mt-4">
              {tenantLeases.length === 0 ? (
                <p className="text-meta text-sm">אין חוזים פעילים.</p>
              ) : (
                <>
                  {tenantLeases.length > 1 && (
                    <p className="mb-3 rounded-xl border border-border/80 bg-muted/20 px-3 py-2 text-sm">
                      <span className="font-semibold">יחידות בשכירות: </span>
                      {tenantLeases
                        .map((l) => (l.unit_number ? `יח׳ ${l.unit_number}` : '—'))
                        .join(' · ')}
                      <span className="text-meta"> — לעריכה או החלפת יחידה השתמשו ב«עריכה» למעלה.</span>
                    </p>
                  )}
                  {tenantLeases.map((lease) => (
                  <div key={lease.id} className="mb-3 rounded-lg border border-border/80 bg-muted/15 p-3 last:mb-0">
                    <DetailRow
                      label="נכס"
                      value={propertyLink(lease.property_id, lease.property_title ?? view.data.property_title)}
                    />
                    <DetailRow
                      label="יחידה"
                      value={
                        lease.unit_id ? (
                          <button
                            type="button"
                            className="text-primary hover:underline"
                            onClick={() => openUnitById(lease.property_id, lease.unit_id!)}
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
                      label={`שכ״ד (${modeLabel})`}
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
                ))}
                </>
              )}
            </DetailSection>

            <DetailSection
              title={`תשלומי חוזה (${tenantPayments.length})`}
              className="mt-4"
            >
              {tenantPayments.filter((p) => p.status === 'overdue').length > 0 && (
                <p className="mb-2 text-sm font-medium text-destructive">
                  {tenantPayments.filter((p) => p.status === 'overdue').length} תשלומים באיחור —{' '}
                  {formatCurrency(
                    tenantPayments.filter((p) => p.status === 'overdue').reduce((s, p) => s + p.amount, 0),
                  )}
                </p>
              )}
              {tenantPayments.length === 0 ? (
                <p className="text-meta text-sm">אין תשלומים רשומים לחוזים הפעילים.</p>
              ) : (
                <>
                  <ul className="max-h-44 space-y-2 overflow-y-auto">
                    {tenantPayments.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40"
                          onClick={() => openPayment(p)}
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
                  <NavLinkButton
                    to={tenantPaymentsHref(view.data.id, view.data.property_id)}
                    onNavigate={navigateAway}
                    variant="ghost"
                    className="mt-2 w-full justify-center"
                  >
                    כל תשלומי השוכר
                  </NavLinkButton>
                </>
              )}
            </DetailSection>

            {view.data.notes?.trim() && (
              <DetailSection title="תיעוד" className="mt-4">
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border/80 bg-muted/20 p-3 text-xs leading-relaxed">
                  {view.data.notes}
                </pre>
              </DetailSection>
            )}

            <TenantDocumentsChecklist
              tenant={view.data}
              managerId={user?.id}
              className="mt-4 border-t border-border pt-4"
            />
          </DetailPanel>
        )}

        {view?.kind === 'payment' && (
          <DetailPanel
            actions={
              <>
                {view.data.tenant_id && (
                  <Button type="button" size="sm" variant="outline" onClick={() => openTenantById(view.data.tenant_id!)}>
                    <User className="h-4 w-4" />
                    שוכר
                  </Button>
                )}
                {view.data.unit_id && view.data.property_id && (
                  <NavLinkButton
                    to={unitDetailHref(view.data.property_id, view.data.unit_id)}
                    onNavigate={navigateAway}
                    variant="outline"
                  >
                    <Home className="h-4 w-4" />
                    יחידה
                  </NavLinkButton>
                )}
                {view.data.property_id && (
                  <NavLinkButton
                    to={`/broker/properties/${view.data.property_id}`}
                    onNavigate={navigateAway}
                    variant="ghost"
                  >
                    <Building2 className="h-4 w-4" />
                    דף נכס
                  </NavLinkButton>
                )}
                {editButton}
              </>
            }
          >
            <DetailRow
              label="שוכר"
              value={
                view.data.tenant_id ? (
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => openTenantById(view.data.tenant_id!)}
                  >
                    {view.data.tenant_name}
                  </button>
                ) : (
                  view.data.tenant_name
                )
              }
            />
            <DetailRow
              label="נכס"
              value={
                view.data.property_id ? propertyLink(view.data.property_id, view.data.property_title) : view.data.property_title
              }
            />
            <DetailRow
              label="יחידה"
              value={
                view.data.unit_id && view.data.property_id
                  ? unitLink(view.data.property_id, view.data.unit_id, view.data.unit_number)
                  : view.data.unit_number
              }
            />
            <DetailRow label="סכום" value={<span className="text-primary">{formatCurrency(view.data.amount)}</span>} />
            <DetailRow label="תאריך יעד" value={formatDate(view.data.due_date)} />
            <DetailRow
              label="סטטוס"
              value={<Badge variant="outline">{PAYMENT_STATUS_LABELS[view.data.status]}</Badge>}
            />
            <DetailRow
              label="אמצעי תשלום"
              value={
                view.data.payment_method
                  ? PAYMENT_METHOD_LABELS[view.data.payment_method as PaymentMethod]
                  : '—'
              }
            />
            <DetailRow label="מספר קבלה" value={view.data.receipt_number} />
            <DetailRow label="הערות" value={view.data.notes} />
            {view.data.paid_at && <DetailRow label="תאריך תשלום" value={formatDate(view.data.paid_at)} />}
          </DetailPanel>
        )}
      </Modal>

      {view?.kind === 'unit' && (
        <UnitFormModal
          open={editKind === 'unit'}
          onClose={() => setEditKind(null)}
          title={`עריכת יחידה ${view.data.unit_number}`}
          propertyId={view.data.property_id}
          tenants={unitPickerTenants.map((t) => ({
            id: t.id,
            full_name: t.full_name,
            company_name: t.company_name,
            phone: t.phone,
            unit_number: t.unit_number,
            id_number: t.id_number,
          }))}
          initial={{
            unit_number: view.data.unit_number,
            unit_name: view.data.unit_name ?? '',
            area_sqm: view.data.area_sqm?.toString() ?? '',
            monthly_rent: view.data.monthly_rent?.toString() ?? '',
            unit_status: view.data.unit_status,
            floor: view.data.floor?.toString() ?? '',
            tenant_id: view.data.tenant_id ?? '',
          }}
          onSubmit={async (values) => {
            const unit = view.data;
            const unit_status = values.tenant_id ? 'occupied' : values.unit_status;
            await updateUnit(unit.id, {
              unit_number: values.unit_number.trim(),
              unit_name: values.unit_name.trim() || undefined,
              area_sqm: values.area_sqm ? Number(values.area_sqm) : undefined,
              monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : undefined,
              unit_status,
              floor: values.floor ? Number(values.floor) : undefined,
            });
            const needsAttach =
              Boolean(values.tenant_id) &&
              values.tenant_id !== unit.tenant_id &&
              !unit.lease_id &&
              user?.id;
            if (needsAttach && values.tenant_id && user?.id) {
              const tenant = unitPickerTenants.find((t) => t.id === values.tenant_id);
              if (tenant) {
                const start = new Date();
                const end = new Date(start);
                end.setFullYear(end.getFullYear() + 1);
                await attachTenantToUnit(user.id, {
                  property_id: unit.property_id,
                  unit_id: unit.id,
                  tenant_id: tenant.id,
                  tenant_name: tenant.full_name,
                  start_date: start.toISOString().slice(0, 10),
                  end_date: end.toISOString().slice(0, 10),
                  monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : unit.monthly_rent ?? 0,
                });
              }
            }
            notifyEntityCreated('unit');
            notifyEntityCreated('lease');
            setEditKind(null);
            await refreshView();
          }}
        />
      )}

      {view?.kind === 'tenant' && (
        <TenantEditModal
          open={editKind === 'tenant'}
          onClose={() => setEditKind(null)}
          tenant={view.data}
          leases={tenantLeases}
          onSaved={async () => {
            notifyEntityCreated('tenant');
            notifyEntityCreated('lease');
            setEditKind(null);
            await refreshView();
          }}
        />
      )}

      {view?.kind === 'payment' && (
        <PaymentFormModal
          open={editKind === 'payment'}
          onClose={() => setEditKind(null)}
          title="עריכת תשלום"
          initial={{
            amount: view.data.amount.toString(),
            due_date: view.data.due_date,
            status: view.data.status,
            payment_method: (view.data.payment_method as PaymentMethod | undefined) ?? 'transfer',
            receipt_number: view.data.receipt_number,
            notes: view.data.notes,
          }}
          onSubmit={async (values) => {
            await updatePayment(view.data.id, {
              amount: Number(values.amount),
              due_date: values.due_date,
              status: values.status,
              payment_method: values.payment_method,
              receipt_number: values.receipt_number || undefined,
              notes: values.notes || undefined,
            });
            notifyEntityCreated('payment');
            setEditKind(null);
            await refreshView();
          }}
        />
      )}
    </>
  );
}

export function stopRowClick(e: React.MouseEvent) {
  e.stopPropagation();
}
