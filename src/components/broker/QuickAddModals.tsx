import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  notifyEntityCreated,
  useQuickAdd,
  type QuickAddType,
} from '../../contexts/QuickAddContext';
import { useSigningLinks } from '../../hooks/useSigningLinks';
import {
  createClient,
  createLead,
  createLease,
  createPayment,
  createProperty,
  updateProperty,
  grantPropertyAccess,
  createTask,
  createTenantWithLease,
  createTenantWithoutLease,
  saveUnitOnboarding,
  fetchAccessiblePropertyIds,
  fetchLeasesForProperties,
  uploadPropertyGallery,
} from '../../lib/services';
import { CLIENT_TYPE_LABELS, LEAD_STATUS_LABELS, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../../types/domain';
import type { ClientType, LeadStatus, TaskPriority, TaskStatus } from '../../types/domain';
import { defaultAmountIncludesVat, defaultNewLeaseVatRateString, LeaseVatFields } from './LeaseVatFields';
import { currentStandardVatRateIl } from '../../lib/rentVat';
import {
  validateEmail,
  validateName,
  validatePhone,
  validatePositiveNumber,
  validateRequired,
  sanitizePhone,
} from '../../lib/validation';
import { CreateSigningLinkModal, type SigningLinkFormValues } from '../property/CreateSigningLinkModal';
import {
  ManagedPropertyCreateWizard,
  managedWizardToInsert,
  type ManagedPropertyWizardMedia,
  type ManagedPropertyWizardValues,
} from '../property/ManagedPropertyCreateWizard';
import {
  MarketingPropertyCreateWizard,
  type MarketingPropertyWizardSubmit,
} from '../property/MarketingPropertyCreateWizard';
import { propertyFormToPayload } from '../property/PropertyFormModal';
import { parseImageUrlLines } from '../ui/PropertyImageUploader';
import { MarketingSubmitError, toUserFacingError } from '../../lib/userFacingErrors';
import { AuctionQuickAddModal } from './AuctionQuickAddModal';
import { TenantOnboardingModal } from './TenantOnboardingModal';
import {
  DUPLICATE_REASON_LABELS,
  findTenantDuplicateCandidates,
  type TenantDuplicateCandidate,
} from '../../lib/tenantDuplicateCandidates';
import { fetchTenants } from '../../lib/services';
import { UnitOnboardingModal } from './UnitOnboardingModal';
import { PaymentFormModal } from './PaymentFormModal';
import { useToast } from '../../contexts/ToastContext';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { MoneyInput } from '../ui/MoneyInput';
import { Modal } from '../ui/Modal';

const SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

function closeAfterSuccess(type: QuickAddType, closeQuickAdd: () => void) {
  notifyEntityCreated(type);
  closeQuickAdd();
}

export function QuickAddModals() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { state, closeQuickAdd } = useQuickAdd();
  const { createLink, fetchLinks, emailSigningLink } = useSigningLinks();

  const handleAgreementCreate = async (values: SigningLinkFormValues) => {
    const result = await createLink({
      client_name: values.client_name,
      client_phone: values.client_phone,
      client_email: values.client_email.trim(),
      deal_type: values.deal_type,
      agreement_type: values.agreement_type,
      property_description: values.property_description.trim(),
      exact_address: values.exact_address.trim(),
      show_address_before_signing: values.show_address_before_signing,
      price: values.price ? Number(values.price) : undefined,
      commission_type: values.commission_type,
      commission_percent: Number(values.commission_percent),
      minimum_commission: values.minimum_commission ? Number(values.minimum_commission) : undefined,
      valid_days: Number(values.valid_days),
      payment_days: Number(values.payment_days),
      broker_name: user?.full_name,
      hidden_details: values.hidden_details || undefined,
      property_id: state.propertyId ?? undefined,
    });
    if (result.error || !result.link?.token) {
      throw new Error(result.error || 'יצירת הקישור נכשלה');
    }
    await fetchLinks();
    notifyEntityCreated('agreement');
    return {
      token: result.link.token,
      linkId: result.link.id,
      clientEmail: values.client_email.trim(),
      clientName: values.client_name.trim(),
      status: result.link.status,
    };
  };

  const handleMarketingPropertyCreate = async (payload: MarketingPropertyWizardSubmit) => {
    if (!user) throw new Error('not auth');
    const publish = payload.intent === 'publish';
    const isEdit = Boolean(payload.resumeListingId);
    let propertyId: string | null = payload.resumePropertyId ?? null;
    let listingId: string | null = payload.resumeListingId ?? null;
    try {
      const { isMarketingVideoProductEnabled } = await import('../../lib/productCapabilities');
      const {
        upsertPropertyMarketingListing,
        ensurePrimaryMarketingUnit,
        uploadMarketingListingImage,
        syncMarketingListingGallery,
        syncMarketingListingVideosFromWizard,
      } = await import('../../lib/services/marketingListingService');
      const { uploadMarketingListingVideo } = await import('../../lib/services/marketingListingVideoService');
      const { requireSupabase } = await import('../../lib/services/serviceHelpers');
      const { marketingStandaloneMeta } = await import('../../lib/propertyPortfolioScope');
      const formPayload = propertyFormToPayload(
        {
          ...payload.form,
          featured: publish,
          visibility: publish ? 'public' : 'private',
        },
        user.id,
      );
      const listingType = formPayload.status === 'for_rent' ? 'rent' : 'sale';
      if (listingId) {
        const client = requireSupabase();
        const { data: mlRow, error: mlErr } = await client
          .from('marketing_listings')
          .select('id, property_id')
          .eq('id', listingId)
          .single();
        if (mlErr || !mlRow) {
          throw new MarketingSubmitError('לא נמצאה מודעה לעריכה.');
        }
        propertyId = (mlRow as { property_id: string }).property_id;
        const { data: propRow, error: propOwnErr } = await client
          .from('properties')
          .select('broker_id')
          .eq('id', propertyId)
          .single();
        if (propOwnErr || !propRow) {
          throw new MarketingSubmitError('לא נמצא נכס למודעה.');
        }
        const brokerId = (propRow as { broker_id: string }).broker_id;
        if (brokerId !== user.id && user.role !== 'admin' && user.role !== 'superadmin') {
          throw new MarketingSubmitError('אין הרשאה לערוך מודעה זו.');
        }
      }
      if (propertyId) {
        const client = requireSupabase();
        const { data: owned, error: ownErr } = await client
          .from('properties')
          .select('id')
          .eq('id', propertyId)
          .eq('broker_id', user.id)
          .maybeSingle();
        if (ownErr || !owned) {
          throw new MarketingSubmitError('לא נמצא נכס להמשך. נסו שוב או פנו לתמיכה.');
        }
        await updateProperty(propertyId, {
          title: formPayload.title,
          city: formPayload.city,
          address: formPayload.address,
          price: formPayload.price,
          visibility: formPayload.visibility,
          featured: formPayload.featured,
          status: formPayload.status,
        });
      } else if (!isEdit) {
        propertyId = await createProperty({
          ...formPayload,
          managed_meta: marketingStandaloneMeta() as Record<string, unknown>,
        });
      }
      const newImageFiles = payload.gallery.items
        .filter((i) => !i.remoteId && i.status === 'pending' && i.file.size > 0)
        .map((i) => i.file);
      const extraUrls = parseImageUrlLines(payload.urlFallback);
      let uploadWarning: string | undefined;
      if (!isEdit && (newImageFiles.length || extraUrls.length)) {
        const { failures } = await uploadPropertyGallery(
          propertyId!,
          newImageFiles,
          payload.gallery.primaryIndex,
          publish ? 'public_listing' : 'private',
          extraUrls,
        );
        if (failures.length) {
          uploadWarning = `הנכס נוצר, אך ${failures.length} תמונות לא הועלו. פתחו את הנכס והשלימו העלאה.`;
        }
      }
      if (!propertyId) {
        throw new MarketingSubmitError('לא נמצא נכס לשמירה. נסו שוב.');
      }
      if (publish) {
        const now = new Date().toISOString();
        await updateProperty(propertyId, {
          auction_sale_consent_at: formPayload.status === 'for_sale' ? now : null,
          auction_rent_consent_at: formPayload.status === 'for_rent' ? now : null,
        });
      }
      // יחידה ראשונה נשמרת גם בטיוטה — מונע marketing_listing_target_immutable בפרסום מעריכה.
      const unitId = await ensurePrimaryMarketingUnit(propertyId);
      const askPrice = payload.form.price ? Number(payload.form.price.replace(/,/g, '')) : null;
      const vatMode =
        payload.marketingAttributes.vatIncluded === true
          ? 'including'
          : payload.marketingAttributes.vatIncluded === false
            ? 'excluding'
            : null;
      const publicAddress = payload.marketingAttributes.showExactAddress
        ? payload.form.address
        : payload.neighborhood || payload.form.city;
      const listing = await upsertPropertyMarketingListing({
        listingId: isEdit ? listingId : undefined,
        propertyId,
        unitId,
        listingType,
        title: payload.form.title,
        description: payload.form.description,
        askPrice: Number.isFinite(askPrice) ? askPrice : null,
        lifecycleStatus: publish ? 'published' : 'draft',
        city: payload.form.city,
        address: publicAddress,
        region: payload.region || null,
        neighborhood: payload.neighborhood || null,
        marketingAreaSqm: payload.marketingAttributes.builtAreaSqm ?? null,
        marketingFloor: payload.marketingAttributes.floor ?? null,
        vatMode,
        availableFrom: payload.marketingAttributes.availableFrom ?? null,
        attributes: payload.marketingAttributes,
      });
      listingId = listing.id;
      if (isEdit) {
        try {
          await syncMarketingListingGallery(
            listing.id,
            payload.gallery,
            payload.initialRemoteImageIds ?? [],
          );
        } catch {
          uploadWarning = uploadWarning ?? 'חלק מתמונות המודעה לא עודכנו בגלריה.';
        }
        for (const url of extraUrls) {
          try {
            const res = await fetch(url);
            const blob = await res.blob();
            const file = new File([blob], 'url-image.jpg', { type: blob.type || 'image/jpeg' });
            await uploadMarketingListingImage(listing.id, file, 99);
          } catch {
            uploadWarning = uploadWarning ?? 'חלק מכתובות התמונות לא נוספו.';
          }
        }
      } else {
        let imgOrder = 0;
        for (const file of newImageFiles) {
          try {
            await uploadMarketingListingImage(listing.id, file, imgOrder++);
          } catch {
            uploadWarning = uploadWarning ?? 'חלק מתמונות המודעה לא הועלו לגלריה הציבורית.';
          }
        }
      }
      if (isMarketingVideoProductEnabled()) {
        const pendingVideoFiles = payload.videos.items
          .filter((i) => i.status === 'pending' && i.file)
          .map((i) => i.file!);
        if (publish && pendingVideoFiles.length) {
          const { assertVideoFilesPlayableForPublish } = await import('../../lib/marketingVideoPlayability');
          const playBlock = await assertVideoFilesPlayableForPublish(pendingVideoFiles);
          if (playBlock) throw new MarketingSubmitError(playBlock);
        }
        if (isEdit) {
          const videoWarn = await syncMarketingListingVideosFromWizard(
            listing.id,
            payload.videos,
            payload.initialRemoteVideoIds ?? [],
          );
          uploadWarning = uploadWarning ?? videoWarn ?? undefined;
        } else {
          const pendingVideos = payload.videos.items.filter((i) => i.status === 'pending' && i.file);
          await Promise.all(
            pendingVideos.map(async (item, sortOrder) => {
              try {
                await uploadMarketingListingVideo({
                  listingId: listing.id,
                  file: item.file!,
                  title: item.title,
                  description: item.description,
                  videoRole: item.videoRole,
                  reelPrimary: item.reelPrimary,
                  sortOrder,
                });
              } catch {
                uploadWarning = uploadWarning ?? 'חלק מהסרטונים לא הועלו.';
              }
            }),
          );
        }
      }
      if (uploadWarning) {
        toast({ variant: 'warning', title: 'נשמר עם אזהרה', description: uploadWarning });
      } else {
        closeAfterSuccess('property', closeQuickAdd);
      }
      if (uploadWarning) closeQuickAdd();
    } catch (e) {
      const face = toUserFacingError(e, { savedPartially: Boolean(propertyId) });
      console.warn('[marketing-property-create]', face.debugCode, e);
      throw new MarketingSubmitError(face.message, {
        propertyId: propertyId ?? undefined,
        listingId: listingId ?? undefined,
      });
    }
  };

  const handleManagedPropertyCreate = async (
    values: ManagedPropertyWizardValues,
    media: ManagedPropertyWizardMedia,
  ) => {
    if (!user) throw new Error('not auth');
    const withUrls = { ...values, imageUrlsText: media.urlFallback || values.imageUrlsText };
    const propertyId = await createProperty(managedWizardToInsert(withUrls, user.id));
    const files = media.gallery.items.filter((i) => i.status === 'pending').map((i) => i.file);
    const extraUrls = parseImageUrlLines(media.urlFallback);
    let uploadWarning: string | undefined;
    if (files.length || extraUrls.length) {
      const { failures } = await uploadPropertyGallery(
        propertyId,
        files,
        media.gallery.primaryIndex,
        'private',
        extraUrls,
      );
      if (failures.length) {
        uploadWarning = `הנכס נוצר, אך ${failures.length} תמונות לא הועלו. פתחו את כרטיס הנכס והשלימו העלאה.`;
      }
    }
    for (const row of values.accessRows) {
      if (!row.email.trim()) continue;
      await grantPropertyAccess({
        propertyId,
        email: row.email,
        permissionLevel: row.permission,
        sharedBy: user.id,
        skipNotify: true,
      });
    }
    notifyEntityCreated('property');
  if (uploadWarning) {
    toast({ variant: 'warning', title: 'הנכס נשמר', description: uploadWarning });
  }
    return propertyId;
  };

  return (
    <>
      <CreateSigningLinkModal
        open={state.type === 'agreement'}
        resumeDraftId={state.brokerageDraftId}
        editSigningLinkId={state.editSigningLinkId}
        propertyId={state.propertyId}
        onClose={closeQuickAdd}
        onSubmit={handleAgreementCreate}
        onLinkCreated={() => void fetchLinks()}
        onSendEmail={(ctx) =>
          emailSigningLink({
            id: ctx.linkId,
            token: ctx.token,
            client_email: ctx.clientEmail,
            client_name: ctx.clientName,
            broker_name: user?.full_name,
            status: ctx.status,
          })
        }
      />

      <ManagedPropertyCreateWizard
        open={state.type === 'property'}
        onClose={closeQuickAdd}
        onSubmit={handleManagedPropertyCreate}
      />

      <MarketingPropertyCreateWizard
        open={state.type === 'marketing_property'}
        editListingId={state.marketingListingId}
        freshCreate={state.freshMarketingWizard}
        onClose={closeQuickAdd}
        onSubmit={handleMarketingPropertyCreate}
      />

      <AuctionQuickAddModal
        open={state.type === 'auction'}
        onClose={closeQuickAdd}
      />

      <LeadFormModal
        open={state.type === 'lead'}
        onClose={closeQuickAdd}
        onSubmit={async (values) => {
          if (!user) throw new Error('not auth');
          await createLead(user.id, values);
          closeAfterSuccess('lead', closeQuickAdd);
        }}
      />

      <ClientFormModal
        open={state.type === 'client'}
        onClose={closeQuickAdd}
        onSubmit={async (values) => {
          if (!user) throw new Error('not auth');
          await createClient(user.id, values);
          closeAfterSuccess('client', closeQuickAdd);
        }}
      />

      <TaskFormModal
        open={state.type === 'task'}
        onClose={closeQuickAdd}
        onSubmit={async (values) => {
          if (!user) throw new Error('not auth');
          await createTask(user.id, values);
          closeAfterSuccess('task', closeQuickAdd);
        }}
      />

      <TenantOnboardingModal
        open={state.type === 'tenant'}
        onClose={closeQuickAdd}
        propertyId={state.propertyId}
        onSubmit={async (values) => {
          if (!user) throw new Error('not auth');
          try {
            await createTenantWithLease(user.id, values);
            toast({
              variant: 'success',
              title: 'השוכר נשמר',
              description: 'השוכר, החוזה והיחידה עודכנו ברשימה.',
            });
            closeAfterSuccess('tenant', closeQuickAdd);
          } catch (err) {
            toast({
              variant: 'error',
              title: 'שמירה נכשלה',
              description: err instanceof Error ? err.message : 'נסו שוב או בדקו הרשאות',
            });
            throw err;
          }
        }}
        onSubmitWithoutLease={async (values) => {
          if (!user) throw new Error('not auth');
          try {
            await createTenantWithoutLease(user.id, values);
            toast({
              variant: 'success',
              title: 'השוכר נשמר',
              description: 'נשמר שוכר ללא חוזה. היחידה לא סומנה כתפוסה.',
            });
            closeAfterSuccess('tenant', closeQuickAdd);
          } catch (err) {
            toast({
              variant: 'error',
              title: 'שמירה נכשלה',
              description: err instanceof Error ? err.message : 'נסו שוב או בדקו הרשאות',
            });
            throw err;
          }
        }}
      />

      <LeaseFormModal
        open={state.type === 'lease'}
        onClose={closeQuickAdd}
        onSubmit={async (values) => {
          if (!user) throw new Error('not auth');
          await createLease(user.id, { ...values, property_id: state.propertyId ?? '' });
          closeAfterSuccess('lease', closeQuickAdd);
        }}
      />

      <UnitOnboardingModal
        open={state.type === 'unit'}
        onClose={closeQuickAdd}
        propertyId={state.propertyId}
        brokerId={user?.id ?? ''}
        onSubmit={async (payload) => {
          if (!user || !state.propertyId) throw new Error('not auth');
          await saveUnitOnboarding(user.id, payload);
          if (payload.occupancy === 'new_tenant') notifyEntityCreated('tenant');
          if (payload.occupancy !== 'vacant') notifyEntityCreated('lease');
          toast({ variant: 'success', title: 'היחידה נשמרה בהצלחה' });
          closeAfterSuccess('unit', closeQuickAdd);
        }}
      />

      <PaymentQuickAddModal
        open={state.type === 'payment'}
        propertyId={state.propertyId}
        onClose={closeQuickAdd}
      />
    </>
  );
}

function PaymentQuickAddModal({
  open,
  propertyId,
  onClose,
}: {
  open: boolean;
  propertyId?: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [leases, setLeases] = useState<Array<{ id: string; label: string }>>([]);
  const [leaseId, setLeaseId] = useState('');

  useEffect(() => {
    if (!open || !user?.id) return;
    void fetchAccessiblePropertyIds(user.id, user.role)
      .then((ids) => {
        const scoped = propertyId ? ids.filter((id) => id === propertyId) : ids;
        return fetchLeasesForProperties(scoped);
      })
      .then((rows) => {
        const active = rows.filter((l) => l.is_active);
        setLeases(
          active.map((l) => ({
            id: l.id,
            label: `${l.tenant_name} · ${l.property_title ?? ''} · יחידה ${l.unit_number ?? '—'}`,
          })),
        );
        setLeaseId(active[0]?.id ?? '');
      });
  }, [open, user?.id, user?.role, propertyId]);

  return (
    <PaymentFormModal
      open={open}
      onClose={onClose}
      title="תשלום חדש"
      showLeaseSelect
      leases={leases}
      leaseId={leaseId}
      onLeaseChange={setLeaseId}
      onSubmit={async (values) => {
        if (!user?.id || !leaseId) throw new Error('יש לבחור חוזה');
        await createPayment({
          lease_id: leaseId,
          amount: Number(values.amount),
          due_date: values.due_date,
          payment_date: values.payment_date || values.due_date,
          payment_method: values.payment_method,
          payment_status: values.status,
          receipt_number: values.receipt_number || undefined,
          notes: values.notes || undefined,
          created_by: user.id,
        });
        closeAfterSuccess('payment', onClose);
      }}
    />
  );
}

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: { full_name?: string; phone?: string; source?: string; status?: LeadStatus };
  onSubmit: (values: { full_name: string; phone: string; source?: string; status?: LeadStatus }) => Promise<void>;
  title?: string;
}

export function LeadFormModal({ open, onClose, initial, onSubmit, title = 'ליד חדש' }: LeadFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState<LeadStatus>('new');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName(initial?.full_name ?? '');
      setPhone(initial?.phone ?? '');
      setSource(initial?.source ?? '');
      setStatus(initial?.status ?? 'new');
      setErrors({});
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const name = validateName(fullName);
    if (!name.isValid) next.full_name = name.error!;
    const phoneResult = validatePhone(phone);
    if (!phoneResult.isValid) next.phone = phoneResult.error!;
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await onSubmit({
        full_name: fullName.trim(),
        phone: phone.trim(),
        source: source.trim() || undefined,
        status: initial?.status !== undefined ? status : undefined,
      });
      setFullName('');
      setPhone('');
      setSource('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="שם מלא" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.full_name} required />
        <Input label="טלפון" value={phone} onChange={(e) => setPhone(sanitizePhone(e.target.value))} error={errors.phone} required />
        <Input label="מקור" value={source} onChange={(e) => setSource(e.target.value)} placeholder="פייסבוק, אתר, המלצה..." />
        {initial?.status !== undefined && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">סטטוס</label>
            <select className={SELECT_CLASS} value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)}>
              {Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : initial?.full_name ? 'שמור' : 'הוסף ליד'}</Button>
        </div>
      </form>
    </Modal>
  );
}

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: { full_name?: string; type?: ClientType; phone?: string; email?: string };
  onSubmit: (values: { full_name: string; type: ClientType; phone?: string; email?: string }) => Promise<void>;
  title?: string;
}

export function ClientFormModal({ open, onClose, initial, onSubmit, title = 'לקוח חדש' }: ClientFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [type, setType] = useState<ClientType>('buyer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName(initial?.full_name ?? '');
      setType(initial?.type ?? 'buyer');
      setPhone(initial?.phone ?? '');
      setEmail(initial?.email ?? '');
      setErrors({});
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const name = validateName(fullName);
    if (!name.isValid) next.full_name = name.error!;
    if (phone) {
      const phoneResult = validatePhone(phone);
      if (!phoneResult.isValid) next.phone = phoneResult.error!;
    }
    if (email) {
      const emailResult = validateEmail(email);
      if (!emailResult.isValid) next.email = emailResult.error!;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await onSubmit({
        full_name: fullName.trim(),
        type,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });
      setFullName('');
      setPhone('');
      setEmail('');
      setType('buyer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="שם מלא" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.full_name} required />
        <div className="space-y-1.5">
          <label className="text-sm font-medium">סוג לקוח</label>
          <select className={SELECT_CLASS} value={type} onChange={(e) => setType(e.target.value as ClientType)}>
            {Object.entries(CLIENT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <Input label="טלפון" value={phone} onChange={(e) => setPhone(sanitizePhone(e.target.value))} error={errors.phone} />
        <Input label='דוא"ל' value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : initial?.full_name ? 'שמור' : 'הוסף לקוח'}</Button>
        </div>
      </form>
    </Modal>
  );
}

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: { title?: string; priority?: TaskPriority; due_date?: string; status?: TaskStatus };
  onSubmit: (values: { title: string; priority: TaskPriority; due_date?: string; status?: TaskStatus }) => Promise<void>;
  title?: string;
}

export function TaskFormModal({ open, onClose, initial, onSubmit, title = 'משימה חדשה' }: TaskFormModalProps) {
  const [taskTitle, setTaskTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<TaskStatus>('open');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTaskTitle(initial?.title ?? '');
      setPriority(initial?.priority ?? 'medium');
      setDueDate(initial?.due_date ?? '');
      setStatus(initial?.status ?? 'open');
      setErrors({});
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const titleResult = validateRequired(taskTitle, 'כותרת');
    if (!titleResult.isValid) next.title = titleResult.error!;
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await onSubmit({
        title: taskTitle.trim(),
        priority,
        due_date: dueDate || undefined,
        status: initial?.status !== undefined ? status : undefined,
      });
      setTaskTitle('');
      setDueDate('');
      setPriority('medium');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="כותרת" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} error={errors.title} required />
        <div className="space-y-1.5">
          <label className="text-sm font-medium">עדיפות</label>
          <select className={SELECT_CLASS} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
            {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <Input label="תאריך יעד" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        {initial?.status !== undefined && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">סטטוס</label>
            <select className={SELECT_CLASS} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : initial?.title ? 'שמור' : 'הוסף משימה'}</Button>
        </div>
      </form>
    </Modal>
  );
}

interface TenantFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: { full_name?: string; phone?: string; email?: string };
  onSubmit: (values: { full_name: string; phone?: string; email?: string }) => Promise<void>;
  title?: string;
}

export function TenantFormModal({ open, onClose, initial, onSubmit, title = 'שוכר חדש' }: TenantFormModalProps) {
  const { user } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState<TenantDuplicateCandidate[]>([]);

  useEffect(() => {
    if (open) {
      setFullName(initial?.full_name ?? '');
      setPhone(initial?.phone ?? '');
      setEmail(initial?.email ?? '');
      setErrors({});
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open || !user?.id) {
      setDuplicateCandidates([]);
      return;
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 9 && !email.trim()) {
      setDuplicateCandidates([]);
      return;
    }
    void fetchTenants(user.id).then((all) => {
      setDuplicateCandidates(
        findTenantDuplicateCandidates(all, { phone, email: email.trim() || undefined }),
      );
    });
  }, [open, user?.id, phone, email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const name = validateName(fullName);
    if (!name.isValid) next.full_name = name.error!;
    if (phone) {
      const phoneResult = validatePhone(phone);
      if (!phoneResult.isValid) next.phone = phoneResult.error!;
    }
    if (email) {
      const emailResult = validateEmail(email);
      if (!emailResult.isValid) next.email = emailResult.error!;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await onSubmit({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      });
      setFullName('');
      setPhone('');
      setEmail('');
    } finally {
      setSaving(false);
    }
  };

  const reasonLabel = (reasons: TenantDuplicateCandidate['reasons']) =>
    reasons.map((r) => DUPLICATE_REASON_LABELS[r]).join(', ');

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="שם / חברה" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.full_name} required />
        <Input label="טלפון" value={phone} onChange={(e) => setPhone(sanitizePhone(e.target.value))} error={errors.phone} />
        <Input label='דוא"ל' value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        {duplicateCandidates.length > 0 && (
          <div
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning"
            role="alert"
          >
            <p className="font-medium">ייתכן שוכר קיים במערכת</p>
            <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
              {duplicateCandidates.slice(0, 3).map((c) => (
                <li key={c.tenantId}>
                  {c.displayHint}
                  {c.reasons.length ? ` — ${reasonLabel(c.reasons)}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : initial?.full_name ? 'שמור' : 'הוסף שוכר'}</Button>
        </div>
      </form>
    </Modal>
  );
}

interface LeaseFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: {
    tenant_name?: string;
    monthly_rent?: string;
    start_date?: string;
    end_date?: string;
  };
  onSubmit: (values: {
    tenant_name: string;
    monthly_rent: number;
    start_date: string;
    end_date: string;
    include_vat?: boolean;
    vat_rate?: number;
    amount_includes_vat?: boolean;
  }) => Promise<void>;
  title?: string;
}

export function LeaseFormModal({ open, onClose, initial, onSubmit, title = 'חוזה חדש' }: LeaseFormModalProps) {
  const [tenantName, setTenantName] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [includeVat, setIncludeVat] = useState(false);
  const [amountIncludesVat, setAmountIncludesVat] = useState(defaultAmountIncludesVat);
  const [vatRate, setVatRate] = useState(defaultNewLeaseVatRateString());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTenantName(initial?.tenant_name ?? '');
      setMonthlyRent(initial?.monthly_rent ?? '');
      setStartDate(initial?.start_date ?? '');
      setEndDate(initial?.end_date ?? '');
      setIncludeVat(false);
      setAmountIncludesVat(defaultAmountIncludesVat());
      setVatRate(defaultNewLeaseVatRateString());
      setErrors({});
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const name = validateName(tenantName);
    if (!name.isValid) next.tenant_name = name.error!;
    const rent = validatePositiveNumber(monthlyRent, true);
    if (!rent.isValid) next.monthly_rent = rent.error!;
    const start = validateRequired(startDate, 'תאריך התחלה');
    if (!start.isValid) next.start_date = start.error!;
    const end = validateRequired(endDate, 'תאריך סיום');
    if (!end.isValid) next.end_date = end.error!;
    if (includeVat) {
      const rate = validatePositiveNumber(vatRate, true);
      if (!rate.isValid) next.vat_rate = rate.error!;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await onSubmit({
        tenant_name: tenantName.trim(),
        monthly_rent: Number(monthlyRent),
        start_date: startDate,
        end_date: endDate,
        include_vat: includeVat,
        vat_rate: includeVat ? Number(vatRate) || currentStandardVatRateIl() : undefined,
        amount_includes_vat: amountIncludesVat,
      });
      setTenantName('');
      setMonthlyRent('');
      setStartDate('');
      setEndDate('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="שם שוכר" value={tenantName} onChange={(e) => setTenantName(e.target.value)} error={errors.tenant_name} required />
        <MoneyInput
          label="דמי שכירות חודשיים"
          value={monthlyRent}
          onChange={setMonthlyRent}
          error={errors.monthly_rent}
          required
        />
        <LeaseVatFields
          monthlyRent={monthlyRent}
          includeVat={includeVat}
          onIncludeVatChange={setIncludeVat}
          amountIncludesVat={amountIncludesVat}
          onAmountIncludesVatChange={setAmountIncludesVat}
          vatRate={vatRate}
          onVatRateChange={setVatRate}
          vatRateError={errors.vat_rate}
        />
        <Input label="תאריך התחלה" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} error={errors.start_date} required />
        <Input label="תאריך סיום" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} error={errors.end_date} required />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : initial?.start_date ? 'שמור' : 'הוסף חוזה'}</Button>
        </div>
      </form>
    </Modal>
  );
}

