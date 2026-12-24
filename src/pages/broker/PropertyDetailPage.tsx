import { BarChart3, Building2, MapPin, Pencil, Plus, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ManagedPaymentsSection } from '../../components/broker/ManagedPaymentsSection';
import { ManagedUnitsSection } from '../../components/broker/ManagedUnitsSection';
import { ManagedUnitsTable } from '../../components/broker/ManagedUnitsTable';
import { PropertyDocumentsSection } from '../../components/broker/PropertyDocumentsSection';
import { PropertyTasksSection } from '../../components/broker/PropertyTasksSection';
import { PropertyTenantsSection } from '../../components/broker/PropertyTenantsSection';
import { PropertyMarketingCard } from '../../components/broker/PropertyMarketingCard';
import { PropertySubNav } from '../../components/broker/PropertySubNav';
import { WorkspaceBreadcrumb, WorkspaceStickyNavStack } from '../../components/ui/StickyWorkspaceNav';
import { PropertyUnitCards } from '../../components/broker/PropertyUnitCards';
import {
  ActivityPanel,
  AgreementsPanel,
  AttentionList,
  MaintenancePanel,
  OverviewFacts,
} from '../../components/property/PropertyWorkspacePanels';
import {
  ManagedPropertyCreateWizard,
  managedWizardToInsert,
  propertyToWizardValues,
} from '../../components/property/ManagedPropertyCreateWizard';
import { PropertyFinancePanel } from '../../components/finance/PropertyFinancePanel';
import { isFinanceLedgerReadEnabled } from '../../lib/productCapabilities';
import { sanitizeManagedPropertyUpdate } from '../../lib/marketingGuard';
import { isBrokerageDraftLink } from '../../lib/services/brokerageAgreementDraftService';
import { PropertyCoverImage } from '../../components/property/PropertyCoverImage';
import { SharePropertyModal } from '../../components/property/SharePropertyModal';
import { UnitOnboardingModal } from '../../components/broker/UnitOnboardingModal';
import { UnitFormModal, type UnitFormValues } from '../../components/property/UnitFormModal';
import { useToast } from '../../contexts/ToastContext';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { PageSkeleton } from '../../components/ui/Skeleton';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import { useAuth } from '../../contexts/AuthContext';
import { isAdminRole } from '../../lib/edgeFunctionErrors';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { addCalendarYearsYmd, businessTodayYmd } from '../../lib/datetimeIl';
import { israelStandardVatRatePercentNow } from '../../lib/vatRates';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { usePropertyWorkspace } from '../../hooks/usePropertyWorkspace';
import type { WorkspaceTab } from '../../lib/propertyWorkspace';
import {
  attachTenantToUnit,
  fetchTenants,
  fetchTenantsForProperties,
  saveUnitOnboarding,
  updateProperty,
  updateUnit,
} from '../../lib/services';
import { prepareTenantsForUnitPicker } from '../../lib/tenantPicker';
import { propertyReportsHref } from '../../lib/workspaceFilterParams';
import { buildLeaseAlerts } from '../../lib/leaseAlerts';
import { loadLeaseAlertLeadDays, loadLeaseAlertPrefs, visibleLeaseAlert } from '../../lib/leaseAlertPrefs';
import { fetchPayments } from '../../lib/services';
import type { Payment } from '../../types/domain';
import type { PropertyUnit, Tenant } from '../../types/domain';

const WORKSPACE_TABS: WorkspaceTab[] = ['activity', 'maintenance'];

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const listLegacy = searchParams.get('list');
  type PropertyTab =
    | WorkspaceTab
    | 'overview'
    | 'units'
    | 'tenants'
    | 'leases'
    | 'payments'
    | 'documents'
    | 'signing'
    | 'tasks';

  const tab: PropertyTab =
    tabParam === 'tenants' && listLegacy === 'leases'
      ? 'leases'
      : tabParam === 'units'
        ? 'units'
        : tabParam === 'tenants'
          ? 'tenants'
          : tabParam === 'leases'
            ? 'leases'
            : tabParam === 'payments'
              ? 'payments'
              : tabParam === 'documents'
                ? 'documents'
                : tabParam === 'signing'
                  ? 'signing'
                  : tabParam === 'tasks'
                  ? 'tasks'
                  : WORKSPACE_TABS.includes(tabParam as WorkspaceTab)
                    ? (tabParam as WorkspaceTab)
                    : 'overview';

  useEffect(() => {
    if (!id) return;
    if (tabParam === 'agreements') {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'signing');
      navigate(`/broker/properties/${id}?${next.toString()}`, { replace: true });
      return;
    }
    if (tabParam === 'tenants' && listLegacy === 'leases') {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'leases');
      next.delete('list');
      navigate(`/broker/properties/${id}?${next.toString()}`, { replace: true });
    }
  }, [tabParam, listLegacy, id, navigate, searchParams]);
  const { user } = useAuth();
  const [propertyPayments, setPropertyPayments] = useState<Payment[]>([]);
  const { toast } = useToast();
  const { property, tenants, leases, links, snapshot, actions, activity, loading, loadError, reload } =
    usePropertyWorkspace(id);
  const propertyHeaderSubtitle =
    tab === 'overview'
      ? undefined
      : tab === 'units'
        ? 'יחידות בנכס'
        : tab === 'tenants'
          ? 'שוכרים בנכס'
          : tab === 'leases'
            ? 'חוזים בנכס'
            : tab === 'payments'
              ? 'תשלומים בנכס'
              : tab === 'documents'
                ? 'מסמכים בנכס'
                : tab === 'signing'
                  ? 'מסמכים לחתימה'
                  : tab === 'tasks'
                  ? 'משימות בנכס'
                  : tab === 'maintenance'
                    ? 'תחזוקה'
                    : tab === 'activity'
                      ? 'פעילות'
                      : undefined;
  const headerShowsVat = ['overview', 'units', 'leases', 'payments'].includes(tab);
  useSetPageHeader(property?.title, propertyHeaderSubtitle, { showRentVat: headerShowsVat });
  const [shareOpen, setShareOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editWizardInitial, setEditWizardInitial] = useState<ReturnType<typeof propertyToWizardValues> | null>(null);
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<PropertyUnit | null>(null);
  const [unitPickerTenants, setUnitPickerTenants] = useState<Tenant[]>([]);

  useEntityCreated(['unit', 'tenant', 'lease', 'agreement'], reload);

  useEffect(() => {
    if (!id) {
      setPropertyPayments([]);
      return;
    }
    void fetchPayments([id]).then(setPropertyPayments).catch(() => setPropertyPayments([]));
  }, [id]);

  useEffect(() => {
    if (!editingUnit || !user?.id) {
      setUnitPickerTenants([]);
      return;
    }
    if (!id) return;
    void Promise.all([fetchTenantsForProperties([id], user.id), fetchTenants(user.id)]).then(
      ([scoped, all]) => setUnitPickerTenants(prepareTenantsForUnitPicker([...scoped, ...all])),
    );
  }, [editingUnit, user?.id, id]);

  const openEdit = () => {
    if (!property) return;
    setEditWizardInitial(propertyToWizardValues(property));
    setEditOpen(true);
  };

  const handleEdit = async (
    values: import('../../components/property/ManagedPropertyCreateWizard').ManagedPropertyWizardValues,
    media: import('../../components/property/ManagedPropertyCreateWizard').ManagedPropertyWizardMedia,
  ) => {
    if (!user || !id) throw new Error('not auth');
    const withUrls = { ...values, imageUrlsText: media.urlFallback || values.imageUrlsText };
    const payload = managedWizardToInsert(withUrls, user.id);
    const rest: Partial<typeof payload> = { ...payload };
    delete rest.broker_id;
    await updateProperty(id, sanitizeManagedPropertyUpdate(rest));
    const { uploadPropertyGallery } = await import('../../lib/services');
    const { parseImageUrlLines } = await import('../../components/ui/PropertyImageUploader');
    const files = media.gallery.items.filter((i) => i.status === 'pending').map((i) => i.file);
    const extraUrls = parseImageUrlLines(media.urlFallback);
    if (files.length || extraUrls.length) {
      const { failures } = await uploadPropertyGallery(id, files, media.gallery.primaryIndex, 'private', extraUrls);
      if (failures.length) {
        toast({
          variant: 'warning',
          title: 'הנכס עודכן',
          description: `${failures.length} תמונות לא הועלו — נסו שוב מהכרטיס.`,
        });
      }
    }
    reload();
  };

  const handleUnitSubmit = async (values: UnitFormValues) => {
    if (!id || !user) throw new Error('not auth');
    if (!editingUnit) return;
    const unit_status = values.tenant_id ? 'occupied' : values.unit_status;
    await updateUnit(editingUnit.id, {
      unit_number: values.unit_number.trim(),
      unit_name: values.unit_name.trim() || undefined,
      area_sqm: values.area_sqm ? Number(values.area_sqm) : undefined,
      monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : undefined,
      unit_status,
      floor: values.floor ? Number(values.floor) : undefined,
    });

    const needsAttach =
      Boolean(values.tenant_id) &&
      values.tenant_id !== editingUnit.tenant_id &&
      !editingUnit.lease_id;

    if (needsAttach) {
      const tenant = unitPickerTenants.find((t) => t.id === values.tenant_id);
      if (tenant) {
        const start = businessTodayYmd();
        const end = addCalendarYearsYmd(start, 1);
        await attachTenantToUnit(user.id, {
          property_id: id,
          unit_id: editingUnit.id,
          tenant_id: tenant.id,
          tenant_name: tenant.full_name,
          start_date: start,
          end_date: end,
          monthly_rent: values.monthly_rent ? Number(values.monthly_rent) : editingUnit.monthly_rent ?? 0,
          include_vat: true,
          vat_rate: israelStandardVatRatePercentNow(),
        });
      }
    }

    setUnitModalOpen(false);
    setEditingUnit(null);
    reload();
  };

  if (loading) return <PageSkeleton cards={4} />;
  if (!property || !snapshot) {
    return (
      <div className="py-20 text-center">
        <p className="text-muted-foreground">{loadError ?? 'נכס לא נמצא'}</p>
        <p className="text-meta mt-2">ייתכן שאין הרשאה לצפות בנכס או שהקישור לא תקין.</p>
        <Link to="/broker/properties" className="mt-4 inline-block text-primary hover:underline">
          חזרה לנכסים
        </Link>
      </div>
    );
  }

  return (
    <div className="workspace-page-stack">
      <WorkspaceBreadcrumb
        items={[
          { label: 'נכסים מנוהלים', to: '/broker/properties' },
          { label: property.title },
        ]}
      />

      {property.images?.[0] ? (
        <div className="relative overflow-hidden rounded-3xl border border-border/80 elevation-card">
          <PropertyCoverImage
            imageRef={property.images[0]}
            className="h-44 sm:h-52"
            imgClassName="h-44 w-full sm:h-52"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-workspace via-workspace/40 to-transparent" />
          <div className="absolute bottom-0 start-0 end-0 p-6">
            <h2 className="text-display text-foreground drop-shadow-sm wrap-anywhere">{property.title}</h2>
            <p className="text-meta mt-1 flex items-center gap-1 text-foreground/90">
              <MapPin className="h-4 w-4" />
              {property.address}, {property.city}
            </p>
          </div>
        </div>
      ) : null}

      <div
        className={
          property.images?.[0]
            ? 'flex flex-wrap items-center justify-end gap-2'
            : 'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'
        }
      >
        {!property.images?.[0] ? (
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Building2 className="h-6 w-6" aria-hidden />
            </span>
            <p className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">
                {property.address}, {property.city}
              </span>
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {tab === 'overview' && (
            <Button variant="outline" onClick={() => navigate(propertyReportsHref(property.id))}>
              <BarChart3 className="h-4 w-4" />
              דוחות הנכס
            </Button>
          )}
          <Button variant="outline" onClick={() => void openEdit()}>
            <Pencil className="h-4 w-4" />
            עריכה
          </Button>
          {tab === 'overview' && (
            <Button onClick={() => setShareOpen(true)}>
              <Share2 className="h-4 w-4" />
              שתף נכס
            </Button>
          )}
        </div>
      </div>

      <WorkspaceStickyNavStack>
        <PropertySubNav propertyId={property.id} />

      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="dashboard-section section-flat-mobile space-y-6">
            <AttentionList actions={actions} propertyId={property.id} />
            {(() => {
              const today = businessTodayYmd();
              const prefs = loadLeaseAlertPrefs(user?.id ?? '');
              const leadDays = loadLeaseAlertLeadDays(user?.id ?? '');
              const alerts = buildLeaseAlerts({ leases, payments: propertyPayments, horizonDays: leadDays }).filter((alert) =>
                visibleLeaseAlert(alert.id, alert.dueDate, today, prefs, alert.daysUntil, leadDays),
              );
              if (alerts.length === 0) return null;
              return (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">התראות חוזה בנכס</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {alerts.slice(0, 6).map((alert) => (
                      <p key={alert.id} className="text-sm">
                        {alert.title} · {alert.detail}
                      </p>
                    ))}
                    <p className="text-xs text-muted-foreground">אין חידוש, חיוב או שליחה אוטומטית.</p>
                  </CardContent>
                </Card>
              );
            })()}
            {(user?.id === property.broker_id || user?.id === property.owner_id || isAdminRole(user?.role)) && (
              <PropertyMarketingCard property={property} onUpdated={reload} />
            )}
            <OverviewFacts property={property} tenants={tenants} leases={leases} snapshot={snapshot} />
          </div>
          <Card className="dashboard-section border-border/80 elevation-card">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>יחידות בנכס</CardTitle>
              <Button size="sm" onClick={() => { setEditingUnit(null); setUnitModalOpen(true); }}>
                <Plus className="h-4 w-4" />
                יחידה חדשה
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <PropertyUnitCards units={property.units} />
              <ManagedUnitsTable
                propertyId={property.id}
                property={{
                  id: property.id,
                  title: property.title,
                  city: property.city,
                  address: property.address,
                }}
                units={property.units}
                onEdit={(unit) => {
                  setEditingUnit(unit);
                  setUnitModalOpen(true);
                }}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'units' && id && <ManagedUnitsSection propertyId={id} />}
      {tab === 'tenants' && id && <PropertyTenantsSection propertyId={id} view="tenants" />}
      {tab === 'leases' && id && <PropertyTenantsSection propertyId={id} view="leases" />}
      {tab === 'payments' && id && (
        <div className="workspace-tab-content space-y-8">
          {isFinanceLedgerReadEnabled() ? (
            <section className="space-y-3 rounded-2xl border border-border/80 bg-card/50 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">כרטסת פיננסית</h2>
              <p className="text-meta text-xs leading-relaxed">
                חיובים, תקבולים ומונים — לא כוללים את רשומות תשלומי השכירות ההיסטוריים. כתיבה נשארת כבויה עד אישור נפרד.
              </p>
              <PropertyFinancePanel propertyId={id} />
            </section>
          ) : null}
          <section className="space-y-3 rounded-2xl border border-dashed border-border/70 bg-card/30 p-4 sm:p-5">
            <h2 className="text-lg font-semibold">תשלומי שכירות היסטוריים</h2>
            <p className="text-meta text-xs leading-relaxed">
              תשלומי השכירות ההיסטוריים נפרדים מהכרטסת הפיננסית, בלי כפל ספירה מול חיובים בכרטסת.
            </p>
            <ManagedPaymentsSection propertyId={id} />
          </section>
        </div>
      )}
      {tab === 'documents' && id && <PropertyDocumentsSection propertyId={id} />}
      {tab === 'signing' && id && (
        <AgreementsPanel
          links={links.filter((l) => l.property_id === id && !isBrokerageDraftLink(l))}
          propertyId={id}
        />
      )}
      {tab === 'tasks' && id && (
        <PropertyTasksSection propertyId={id} propertyTitle={property.title} />
      )}

      {tab === 'activity' && <ActivityPanel items={activity} />}
      {tab === 'maintenance' && (
        <MaintenancePanel count={snapshot.maintenanceUnits} propertyId={property.id} />
      )}
      </WorkspaceStickyNavStack>

      <SharePropertyModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        propertyId={property.id}
        propertyTitle={property.title}
      />

      {editWizardInitial ? (
        <ManagedPropertyCreateWizard
          open={editOpen}
          mode="edit"
          initialValues={editWizardInitial}
          onClose={() => setEditOpen(false)}
          onSubmit={handleEdit}
        />
      ) : null}

      <UnitOnboardingModal
        open={unitModalOpen && !editingUnit}
        onClose={() => setUnitModalOpen(false)}
        propertyId={id}
        brokerId={user?.id ?? ''}
        onSubmit={async (payload) => {
          if (!user || !id) throw new Error('not auth');
          await saveUnitOnboarding(user.id, payload);
          if (payload.occupancy === 'new_tenant') notifyEntityCreated('tenant');
          if (payload.occupancy !== 'vacant') notifyEntityCreated('lease');
          notifyEntityCreated('unit');
          toast({ variant: 'success', title: 'היחידה נשמרה בהצלחה' });
          setUnitModalOpen(false);
          reload();
        }}
      />

      <UnitFormModal
        open={Boolean(editingUnit)}
        onClose={() => {
          setUnitModalOpen(false);
          setEditingUnit(null);
        }}
        onSubmit={handleUnitSubmit}
        title={editingUnit ? `עריכת יחידה ${editingUnit.unit_number}` : 'עריכת יחידה'}
        propertyId={id}
        tenants={unitPickerTenants.map((t) => ({
          id: t.id,
          full_name: t.full_name,
          company_name: t.company_name,
          phone: t.phone,
          unit_number: t.unit_number,
          id_number: t.id_number,
        }))}
        initial={
          editingUnit
            ? {
                unit_number: editingUnit.unit_number,
                unit_name: editingUnit.unit_name ?? '',
                area_sqm: editingUnit.area_sqm != null ? String(editingUnit.area_sqm) : '',
                monthly_rent: editingUnit.monthly_rent != null ? String(editingUnit.monthly_rent) : '',
                unit_status: editingUnit.unit_status,
                floor: editingUnit.floor != null ? String(editingUnit.floor) : '',
                tenant_id: editingUnit.tenant_id ?? '',
              }
            : undefined
        }
      />
    </div>
  );
}
