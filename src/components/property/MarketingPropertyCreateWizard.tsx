import { ChevronDown, Megaphone } from 'lucide-react';
import { DirectionalChevron } from '../ui/DirectionalIcon';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { PROPERTY_STATUS_LABELS } from '../../lib/constants';
import { validatePositiveNumber, validateRequired } from '../../lib/validation';
import type { PropertyStatus } from '../../types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ProcessFlowSteps } from '../ui/ProcessFlowSteps';
import {
  PropertyImageUploader,
  type PropertyImageUploaderValue,
} from '../ui/PropertyImageUploader';
import {
  PropertyVideoUploader,
  type PropertyVideoUploaderValue,
} from './PropertyVideoUploader';
import { isMarketingVideoProductEnabled } from '../../lib/productCapabilities';
import type { PropertyFormValues } from './PropertyFormModal';
import { sanitizePrice } from '../../lib/validation';
import { MarketingSubmitError } from '../../lib/userFacingErrors';
import {
  CONDITION_LABELS,
  MARKETING_SUBTYPE_LABELS,
  emptyMarketingAttributes,
  subtypeGroup,
  type MarketingListingAttributes,
  type MarketingPropertySubtype,
  type PropertyCondition,
} from '../../lib/marketingListingAttributes';
import { marketingSubtypeToPropertyKind } from '../../lib/marketingSubtypeMap';
import { MarketingAmenityPicker } from './marketing-wizard/MarketingAmenityPicker';
import { MarketingListingPreview } from './marketing-wizard/MarketingListingPreview';
import { MarketingCommercialFields } from './marketing-wizard/MarketingCommercialFields';
import { fetchMarketingWizardEditBundle } from '../../lib/services/marketingWizardEditService';
import {
  beginFreshMarketingWizardScope,
  clearMarketingWizardDraftForScope,
  loadMarketingWizardDraft,
  readActiveMarketingWizardScope,
  saveMarketingWizardDraft,
  setActiveMarketingWizardScope,
} from '../../lib/marketingPropertyWizardDraft';

const STEP_LABELS_BASE = [
  'סוג עסקה ונכס',
  'מיקום',
  'מאפיינים',
  'מחיר ותנאים',
  'תמונות',
  'סיכום ותצוגה מקדימה',
] as const;

const SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

export type MarketingPublishIntent = 'draft' | 'publish';

export type MarketingPropertyWizardSubmit = {
  form: PropertyFormValues;
  marketingAttributes: MarketingListingAttributes;
  region: string;
  neighborhood: string;
  gallery: PropertyImageUploaderValue;
  videos: PropertyVideoUploaderValue;
  urlFallback: string;
  intent: MarketingPublishIntent;
  resumePropertyId?: string | null;
  resumeListingId?: string | null;
  initialRemoteImageIds?: string[];
  initialRemoteVideoIds?: string[];
};

type Props = {
  open: boolean;
  editListingId?: string | null;
  freshCreate?: boolean;
  onClose: () => void;
  onSubmit: (payload: MarketingPropertyWizardSubmit) => Promise<void>;
};

const EMPTY_FORM: PropertyFormValues = {
  title: '',
  kind: 'apartment',
  status: 'for_sale',
  visibility: 'private',
  price: '',
  city: '',
  address: '',
  rooms: '',
  bathrooms: '',
  area_sqm: '',
  floor: '',
  total_floors: '',
  parking_spots: '',
  year_built: '',
  lat: '',
  lng: '',
  description: '',
  featured: false,
};

const EMPTY_GALLERY: PropertyImageUploaderValue = { items: [], primaryIndex: 0 };
const EMPTY_VIDEOS: PropertyVideoUploaderValue = { items: [], primaryIndex: 0 };

export function MarketingPropertyCreateWizard({ open, editListingId, freshCreate, onClose, onSubmit }: Props) {
  const videoEnabled = isMarketingVideoProductEnabled();
  const STEPS = videoEnabled
    ? [...STEP_LABELS_BASE.slice(0, 5), 'סרטונים', STEP_LABELS_BASE[5]]
    : [...STEP_LABELS_BASE];
  const summaryStep = STEPS.length - 1;
  const videoStep = videoEnabled ? STEPS.length - 2 : -1;
  const imagesStep = videoEnabled ? 4 : 4;
  const priceStep = 3;
  const detailsStep = 2;
  const locationStep = 1;

  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<PropertyFormValues>(EMPTY_FORM);
  const [attrs, setAttrs] = useState<MarketingListingAttributes>(emptyMarketingAttributes());
  const [region, setRegion] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [gallery, setGallery] = useState<PropertyImageUploaderValue>(EMPTY_GALLERY);
  const [videos, setVideos] = useState<PropertyVideoUploaderValue>(EMPTY_VIDEOS);
  const [urlFallback, setUrlFallback] = useState('');
  const [intent, setIntent] = useState<MarketingPublishIntent>('draft');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [resumePropertyId, setResumePropertyId] = useState<string | null>(null);
  const [resumeListingId, setResumeListingId] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [initialRemoteImageIds, setInitialRemoteImageIds] = useState<string[]>([]);
  const [initialRemoteVideoIds, setInitialRemoteVideoIds] = useState<string[]>([]);
  const hydratedRef = useRef(false);
  const editListingRef = useRef<string | null>(null);
  const draftScopeRef = useRef<string>('new');

  const markDirty = useCallback(() => {
    if (hydratedRef.current) setDirty(true);
  }, []);

  useEffect(() => {
    if (!open) {
      hydratedRef.current = false;
      setDirty(false);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setLoadingEdit(true);
      setErrors({});
      setStep(0);
      setIntent('draft');
      setAdvancedOpen(false);
      hydratedRef.current = false;
      editListingRef.current = editListingId ?? null;

      if (editListingId) {
        draftScopeRef.current = editListingId;
        if (user?.id) setActiveMarketingWizardScope(user.id, editListingId);
        try {
          const bundle = await fetchMarketingWizardEditBundle(editListingId);
          if (cancelled) return;
          setForm(bundle.form);
          setAttrs(bundle.marketingAttributes);
          setRegion(bundle.region);
          setNeighborhood(bundle.neighborhood);
          setGallery(bundle.gallery);
          setVideos(bundle.videos);
          setUrlFallback('');
          setResumePropertyId(bundle.propertyId);
          setResumeListingId(bundle.listingId);
          setInitialRemoteImageIds(bundle.existingImageIds);
          setInitialRemoteVideoIds(
            bundle.videos.items.map((v) => v.remoteId).filter((id): id is string => Boolean(id)),
          );
        } catch (e) {
          if (!cancelled) {
            setErrors({
              form: (e as Error).message || 'לא הצלחנו לטעון את המודעה לעריכה.',
            });
          }
        } finally {
          if (!cancelled) {
            hydratedRef.current = true;
            setLoadingEdit(false);
          }
        }
        return;
      }

      let scopeKey = user?.id
        ? freshCreate
          ? beginFreshMarketingWizardScope(user.id)
          : readActiveMarketingWizardScope(user.id) ?? beginFreshMarketingWizardScope(user.id)
        : 'new';
      draftScopeRef.current = scopeKey;
      const localDraft = user?.id ? loadMarketingWizardDraft(user.id, scopeKey) : null;
      if (localDraft?.payload && !freshCreate) {
        setForm(localDraft.payload.form);
        setAttrs(localDraft.payload.marketingAttributes);
        setRegion(localDraft.payload.region);
        setNeighborhood(localDraft.payload.neighborhood);
        setUrlFallback(localDraft.payload.urlFallback);
        setGallery(EMPTY_GALLERY);
        setVideos(EMPTY_VIDEOS);
        setResumePropertyId(localDraft.propertyId);
        setResumeListingId(localDraft.listingId);
        setStep(localDraft.step);
        setInitialRemoteImageIds([]);
        setInitialRemoteVideoIds([]);
      } else {
        setForm(EMPTY_FORM);
        setAttrs(emptyMarketingAttributes());
        setRegion('');
        setNeighborhood('');
        setGallery(EMPTY_GALLERY);
        setVideos(EMPTY_VIDEOS);
        setUrlFallback('');
        setResumePropertyId(null);
        setResumeListingId(null);
        setInitialRemoteImageIds([]);
        setInitialRemoteVideoIds([]);
      }
      hydratedRef.current = true;
      setLoadingEdit(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [open, editListingId, freshCreate, user?.id]);

  useEffect(() => {
    if (!open || !dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [open, dirty]);

  useEffect(() => {
    if (!open || !user?.id || !hydratedRef.current || editListingRef.current) return;
    if (!dirty && !resumePropertyId && step === 0) return;
    const t = window.setTimeout(() => {
      if (!resumePropertyId && !resumeListingId) return;
      const scopeKey = resumeListingId || draftScopeRef.current;
      saveMarketingWizardDraft(user.id, scopeKey, {
        brokerId: user.id,
        scopeKey,
        propertyId: resumePropertyId ?? '',
        listingId: resumeListingId ?? '',
        step,
        savedAt: new Date().toISOString(),
        payload: { form, marketingAttributes: attrs, region, neighborhood, urlFallback },
      });
    }, 800);
    return () => window.clearTimeout(t);
  }, [
    open,
    user?.id,
    dirty,
    form,
    attrs,
    region,
    neighborhood,
    urlFallback,
    step,
    resumePropertyId,
    resumeListingId,
  ]);

  const requestClose = () => {
    if (dirty && !saving) {
      const ok = window.confirm('יש שינויים שלא נשמרו. לסגור בלי לשמור?');
      if (!ok) return;
      if (user?.id) {
        clearMarketingWizardDraftForScope(
          user.id,
          resumeListingId || editListingId || draftScopeRef.current,
        );
      }
    }
    onClose();
  };

  const setField = <K extends keyof PropertyFormValues>(key: K, value: PropertyFormValues[K]) => {
    markDirty();
    setForm((f) => ({ ...f, [key]: value }));
  };

  const patchAttrs = (patch: Partial<MarketingListingAttributes>) => {
    markDirty();
    setAttrs((a) => ({ ...a, ...patch }));
  };

  const validateStep = (index: number): boolean => {
    const next: Record<string, string> = {};
    if (index === 0) {
      const t = validateRequired(form.title, 'כותרת המודעה');
      if (!t.isValid) next.title = t.error!;
    }
    if (index === locationStep) {
      const c = validateRequired(form.city, 'עיר');
      if (!c.isValid) next.city = c.error!;
    }
    if (index === priceStep) {
      const p = validatePositiveNumber(form.price, true);
      if (!p.isValid) next.price = p.error!;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const mergedForm = useMemo((): PropertyFormValues => {
    return {
      ...form,
      kind: marketingSubtypeToPropertyKind(attrs.subtype),
      rooms: attrs.rooms != null ? String(attrs.rooms) : form.rooms,
      bathrooms: attrs.bathrooms != null ? String(attrs.bathrooms) : form.bathrooms,
      area_sqm: attrs.builtAreaSqm != null ? String(attrs.builtAreaSqm) : form.area_sqm,
      floor: attrs.floor != null ? String(attrs.floor) : form.floor,
      total_floors: attrs.totalFloors != null ? String(attrs.totalFloors) : form.total_floors,
      parking_spots: attrs.parkingSpots != null ? String(attrs.parkingSpots) : form.parking_spots,
      year_built: attrs.yearBuilt != null ? String(attrs.yearBuilt) : form.year_built,
      address: attrs.showExactAddress ? form.address : form.address,
    };
  }, [form, attrs]);

  const handleSave = async (publishIntent: MarketingPublishIntent) => {
    if (!validateStep(0) || !validateStep(locationStep) || !validateStep(priceStep)) {
      setStep(0);
      return;
    }
    const hasUploadErrors = gallery.items.some((i) => i.status === 'error');
    if (hasUploadErrors) {
      setErrors({ form: 'תקנו או הסירו תמונות שנכשלו לפני השמירה.' });
      setStep(imagesStep);
      return;
    }
    const videoErrors = videos.items.some((i) => i.status === 'error');
    if (videoErrors) {
      setErrors({ form: 'תקנו או הסירו סרטונים שנכשלו לפני השמירה.' });
      setStep(videoStep);
      return;
    }
    if (publishIntent === 'publish' && videoEnabled) {
      const { assertVideoFilesPlayableForPublish } = await import('../../lib/marketingVideoPlayability');
      const newVideoFiles = videos.items
        .filter((i) => i.file && !i.remoteId && i.status === 'pending')
        .map((i) => i.file!);
      if (newVideoFiles.length) {
        const block = await assertVideoFilesPlayableForPublish(newVideoFiles);
        if (block) {
          setErrors({ form: block });
          setStep(videoStep);
          return;
        }
      }
    }
    setSaving(true);
    setIntent(publishIntent);
    try {
      await onSubmit({
        form: {
          ...mergedForm,
          featured: publishIntent === 'publish',
          visibility: publishIntent === 'publish' ? 'public' : 'private',
        },
        marketingAttributes: attrs,
        region,
        neighborhood,
        gallery,
        videos,
        urlFallback,
        intent: publishIntent,
        resumePropertyId,
        resumeListingId,
        initialRemoteImageIds,
        initialRemoteVideoIds,
      });
      if (user?.id) {
        const scopeKey = resumeListingId || editListingId || draftScopeRef.current;
        clearMarketingWizardDraftForScope(user.id, scopeKey);
      }
      setDirty(false);
      onClose();
    } catch (e) {
      if (e instanceof MarketingSubmitError && e.resume?.propertyId) {
        setResumePropertyId(e.resume.propertyId);
        if (e.resume.listingId) setResumeListingId(e.resume.listingId);
      }
      const msg = (e as Error).message || 'לא הצלחנו לשמור את המודעה. נסו שוב.';
      setErrors({ form: msg });
    } finally {
      setSaving(false);
    }
  };

  const group = subtypeGroup(attrs.subtype);
  const forRent = form.status === 'for_rent';
  const videoCount = videos.items.filter(
    (v) => v.status === 'pending' || v.status === 'ready',
  ).length;

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title={editListingId ? 'עריכת מודעה לשיווק' : 'הוספת נכס לשיווק'}
      size="xl"
      closeOnBackdrop={!saving && !dirty}
    >
      <div className="space-y-6">
        {loadingEdit ? (
          <p className="text-sm text-muted-foreground">טוען נתוני מודעה…</p>
        ) : null}
        {dirty ? (
          <p className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning">
            יש שינויים שלא נשמרו — שמרו טיוטה או פרסמו לפני יציאה.
          </p>
        ) : null}
        <ProcessFlowSteps activeIndex={step} steps={STEPS.map((title) => ({ title }))} />

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="כותרת המודעה *"
              className="sm:col-span-2"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              error={errors.title}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium">סוג עסקה</label>
              <select
                className={SELECT_CLASS}
                value={form.status}
                onChange={(e) => setField('status', e.target.value as PropertyStatus)}
              >
                <option value="for_sale">{PROPERTY_STATUS_LABELS.for_sale}</option>
                <option value="for_rent">{PROPERTY_STATUS_LABELS.for_rent}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">סוג נכס</label>
              <select
                className={SELECT_CLASS}
                value={attrs.subtype}
                onChange={(e) => {
                  const subtype = e.target.value as MarketingPropertySubtype;
                  markDirty();
                  setAttrs(emptyMarketingAttributes(subtype));
                }}
              >
                {Object.entries(MARKETING_SUBTYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === locationStep && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="אזור"
              value={region}
              onChange={(e) => {
                markDirty();
                setRegion(e.target.value);
              }}
              placeholder="למשל: מרכז"
            />
            <Input label="עיר / יישוב *" value={form.city} onChange={(e) => setField('city', e.target.value)} error={errors.city} />
            <Input
              label="שכונה"
              value={neighborhood}
              onChange={(e) => {
                markDirty();
                setNeighborhood(e.target.value);
              }}
            />
            <Input label="רחוב ומספר בית" value={form.address} onChange={(e) => setField('address', e.target.value)} />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className="rounded border-border"
                checked={Boolean(attrs.showExactAddress)}
                onChange={(e) => patchAttrs({ showExactAddress: e.target.checked })}
              />
              הצגת כתובת מדויקת בפרסום הציבורי
            </label>
            {!attrs.showExactAddress ? (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                לציבור יוצגו אזור/שכונה בלבד — לא הרחוב והמספר.
              </p>
            ) : null}
          </div>
        )}

        {step === detailsStep && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="שטח בנוי (מ״ר)"
                value={attrs.builtAreaSqm != null ? String(attrs.builtAreaSqm) : ''}
                onChange={(e) =>
                  patchAttrs({ builtAreaSqm: e.target.value ? Number(e.target.value) : undefined })
                }
              />
              {group === 'residential' ? (
                <Input
                  label="שטח מגרש (מ״ר)"
                  value={attrs.plotAreaSqm != null ? String(attrs.plotAreaSqm) : ''}
                  onChange={(e) =>
                    patchAttrs({ plotAreaSqm: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              ) : null}
              {group === 'residential' ? (
                <Input
                  label="חדרים (כולל חצאי)"
                  value={attrs.rooms != null ? String(attrs.rooms) : ''}
                  onChange={(e) =>
                    patchAttrs({ rooms: e.target.value ? Number(e.target.value) : undefined })
                  }
                />
              ) : null}
              <Input
                label="חדרי רחצה"
                value={attrs.bathrooms != null ? String(attrs.bathrooms) : ''}
                onChange={(e) =>
                  patchAttrs({ bathrooms: e.target.value ? Number(e.target.value) : undefined })
                }
              />
              <Input
                label="קומה"
                value={attrs.floor != null ? String(attrs.floor) : ''}
                onChange={(e) => patchAttrs({ floor: e.target.value ? Number(e.target.value) : undefined })}
              />
              <Input
                label="קומות בבניין"
                value={attrs.totalFloors != null ? String(attrs.totalFloors) : ''}
                onChange={(e) =>
                  patchAttrs({ totalFloors: e.target.value ? Number(e.target.value) : undefined })
                }
              />
              <div className="space-y-1.5">
                <label className="text-sm font-medium">מצב הנכס</label>
                <select
                  className={SELECT_CLASS}
                  value={attrs.condition ?? ''}
                  onChange={(e) =>
                    patchAttrs({
                      condition: (e.target.value || undefined) as PropertyCondition | undefined,
                    })
                  }
                >
                  <option value="">לא צוין</option>
                  {Object.entries(CONDITION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="שנת בנייה"
                value={attrs.yearBuilt != null ? String(attrs.yearBuilt) : ''}
                onChange={(e) =>
                  patchAttrs({ yearBuilt: e.target.value ? Number(e.target.value) : undefined })
                }
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">מאפיינים לבחירה</p>
              <MarketingAmenityPicker
                value={attrs.amenities}
                onChange={(amenities) => patchAttrs({ amenities })}
                forRent={forRent}
                disabled={saving}
              />
            </div>
            <button
              type="button"
              className="flex w-full items-center justify-between rounded-xl border border-border px-4 py-3 text-sm font-medium"
              onClick={() => setAdvancedOpen((o) => !o)}
            >
              מאפיינים מתקדמים לפי סוג נכס
              <ChevronDown className={`h-4 w-4 transition ${advancedOpen ? 'rotate-180' : ''}`} />
            </button>
            {advancedOpen ? (
              <div className="rounded-xl border border-dashed border-border p-4">
                <MarketingCommercialFields attrs={attrs} onPatch={patchAttrs} disabled={saving} />
              </div>
            ) : null}
          </div>
        )}

        {step === priceStep && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              className="sm:col-span-2"
              label={forRent ? 'שכירות חודשית (₪) *' : 'מחיר מבוקש (₪) *'}
              value={form.price}
              onChange={(e) => setField('price', sanitizePrice(e.target.value))}
              error={errors.price}
            />
            <Input
              label="ארנונה (₪)"
              value={attrs.arnonaMonthly != null ? String(attrs.arnonaMonthly) : ''}
              onChange={(e) =>
                patchAttrs({ arnonaMonthly: e.target.value ? Number(e.target.value) : undefined })
              }
            />
            <Input
              label="ועד בית / ניהול (₪)"
              value={attrs.hoaMonthly != null ? String(attrs.hoaMonthly) : ''}
              onChange={(e) => patchAttrs({ hoaMonthly: e.target.value ? Number(e.target.value) : undefined })}
            />
            {group === 'commercial' ? (
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-sm font-medium">מע״מ במחיר</label>
                <select
                  className={SELECT_CLASS}
                  value={attrs.vatIncluded === true ? 'incl' : attrs.vatIncluded === false ? 'excl' : ''}
                  onChange={(e) =>
                    patchAttrs({
                      vatIncluded:
                        e.target.value === 'incl' ? true : e.target.value === 'excl' ? false : undefined,
                    })
                  }
                >
                  <option value="">לא צוין</option>
                  <option value="incl">כולל מע״מ</option>
                  <option value="excl">לא כולל מע״מ</option>
                </select>
              </div>
            ) : null}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-medium">תיאור שיווקי</label>
              <textarea
                className="min-h-28 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
              />
            </div>
          </div>
        )}

        {step === imagesStep && (
          <PropertyImageUploader
            value={gallery}
            onChange={(g) => {
              markDirty();
              setGallery(g);
            }}
            disabled={saving}
            showUrlFallback
            urlFallback={urlFallback}
            onUrlFallbackChange={(t) => {
              markDirty();
              setUrlFallback(t);
            }}
          />
        )}

        {videoEnabled && step === videoStep ? (
          <PropertyVideoUploader
            value={videos}
            onChange={(v) => {
              markDirty();
              setVideos(v);
            }}
            disabled={saving}
          />
        ) : null}

        {step === summaryStep && user ? (
          <div className="space-y-4">
            <MarketingListingPreview
              title={form.title}
              status={form.status}
              city={form.city}
              region={region}
              neighborhood={neighborhood}
              address={form.address}
              showExactAddress={attrs.showExactAddress}
              price={form.price}
              description={form.description}
              attrs={attrs}
              imageCount={gallery.items.length}
              videoCount={videoCount}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => void handleSave('draft')}>
                שמירת טיוטה
              </Button>
              <Button type="button" disabled={saving} onClick={() => void handleSave('publish')}>
                <Megaphone className="h-4 w-4" />
                פרסום מודעה
              </Button>
            </div>
          </div>
        ) : null}

        {errors.form ? (
          <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-sm text-destructive">{errors.form}</p>
            {step === summaryStep ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setErrors((e) => ({ ...e, form: '' }));
                  void handleSave(intent);
                }}
              >
                ניסיון חוזר
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={step === 0 ? requestClose : () => setStep((s) => s - 1)}
            disabled={saving || loadingEdit}
          >
            {step === 0 ? 'ביטול' : (
              <>
                <DirectionalChevron direction="back" className="h-4 w-4" />
                הקודם
              </>
            )}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={goNext} disabled={saving || loadingEdit}>
              המשך
              <DirectionalChevron direction="forward" className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}