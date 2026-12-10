import { ChevronDown, Megaphone } from 'lucide-react';
import { DirectionalChevron } from '../ui/DirectionalIcon';
import { useEffect, useMemo, useState } from 'react';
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
};

type Props = {
  open: boolean;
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

export function MarketingPropertyCreateWizard({ open, onClose, onSubmit }: Props) {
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

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY_FORM);
    setAttrs(emptyMarketingAttributes());
    setRegion('');
    setNeighborhood('');
    setGallery(EMPTY_GALLERY);
    setVideos(EMPTY_VIDEOS);
    setUrlFallback('');
    setIntent('draft');
    setStep(0);
    setErrors({});
    setResumePropertyId(null);
    setResumeListingId(null);
    setAdvancedOpen(false);
  }, [open]);

  const setField = <K extends keyof PropertyFormValues>(key: K, value: PropertyFormValues[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const patchAttrs = (patch: Partial<MarketingListingAttributes>) => {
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
      });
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
  const videoCount = videos.items.filter((v) => v.status === 'pending').length;

  return (
    <Modal open={open} onClose={onClose} title="הוספת נכס לשיווק" size="xl" closeOnBackdrop={!saving}>
      <div className="space-y-6">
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
            <Input label="אזור" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="למשל: מרכז" />
            <Input label="עיר / יישוב *" value={form.city} onChange={(e) => setField('city', e.target.value)} error={errors.city} />
            <Input label="שכונה" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} />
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
              <div className="grid gap-3 rounded-xl border border-dashed border-border p-4 sm:grid-cols-2">
                {attrs.subtype === 'office' || attrs.subtype === 'office_tower' ? (
                  <>
                    <Input
                      label="חדרי עבודה"
                      value={attrs.commercialOffice?.workRooms != null ? String(attrs.commercialOffice.workRooms) : ''}
                      onChange={(e) =>
                        patchAttrs({
                          commercialOffice: {
                            ...attrs.commercialOffice,
                            workRooms: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                    <Input
                      label="דמי ניהול (₪)"
                      value={
                        attrs.commercialOffice?.managementFeeMonthly != null
                          ? String(attrs.commercialOffice.managementFeeMonthly)
                          : ''
                      }
                      onChange={(e) =>
                        patchAttrs({
                          commercialOffice: {
                            ...attrs.commercialOffice,
                            managementFeeMonthly: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                    />
                  </>
                ) : null}
                {attrs.subtype === 'store' ? (
                  <Input
                    label="שטח מסחרי (מ״ר)"
                    value={attrs.commercialStore?.retailAreaSqm != null ? String(attrs.commercialStore.retailAreaSqm) : ''}
                    onChange={(e) =>
                      patchAttrs({
                        commercialStore: {
                          ...attrs.commercialStore,
                          retailAreaSqm: e.target.value ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                  />
                ) : null}
                {attrs.subtype === 'warehouse' || attrs.subtype === 'logistics' || attrs.subtype === 'industrial' ? (
                  <Input
                    label="גובה תקרה (מ')"
                    value={attrs.industrial?.ceilingHeightM != null ? String(attrs.industrial.ceilingHeightM) : ''}
                    onChange={(e) =>
                      patchAttrs({
                        industrial: {
                          ...attrs.industrial,
                          ceilingHeightM: e.target.value ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                  />
                ) : null}
                {attrs.subtype === 'plot' ? (
                  <Input
                    label="שטח קרקע (מ״ר)"
                    value={attrs.plot?.landAreaSqm != null ? String(attrs.plot.landAreaSqm) : ''}
                    onChange={(e) =>
                      patchAttrs({
                        plot: {
                          ...attrs.plot,
                          landAreaSqm: e.target.value ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                  />
                ) : null}
                {attrs.subtype === 'income_property' ? (
                  <Input
                    label="הכנסה חודשית מדווחת (₪)"
                    value={attrs.income?.monthlyIncomeReported != null ? String(attrs.income.monthlyIncomeReported) : ''}
                    onChange={(e) =>
                      patchAttrs({
                        income: {
                          ...attrs.income,
                          monthlyIncomeReported: e.target.value ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                  />
                ) : null}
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
            onChange={setGallery}
            disabled={saving}
            showUrlFallback
            urlFallback={urlFallback}
            onUrlFallbackChange={setUrlFallback}
          />
        )}

        {videoEnabled && step === videoStep ? (
          <PropertyVideoUploader value={videos} onChange={setVideos} disabled={saving} />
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
          <Button type="button" variant="outline" onClick={step === 0 ? onClose : () => setStep((s) => s - 1)} disabled={saving}>
            {step === 0 ? 'ביטול' : (
              <>
                <DirectionalChevron direction="back" className="h-4 w-4" />
                הקודם
              </>
            )}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={goNext} disabled={saving}>
              המשך
              <DirectionalChevron direction="forward" className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}