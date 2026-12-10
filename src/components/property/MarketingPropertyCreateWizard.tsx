import { Megaphone } from 'lucide-react';
import { DirectionalChevron } from '../ui/DirectionalIcon';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { PROPERTY_KIND_LABELS, PROPERTY_STATUS_LABELS } from '../../lib/constants';
import { validatePositiveNumber, validateRequired } from '../../lib/validation';
import type { PropertyKind, PropertyStatus } from '../../types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ProcessFlowSteps } from '../ui/ProcessFlowSteps';
import {
  PropertyImageUploader,
  type PropertyImageUploaderValue,
  parseImageUrlLines,
} from '../ui/PropertyImageUploader';
import {
  PropertyVideoUploader,
  type PropertyVideoUploaderValue,
} from './PropertyVideoUploader';
import { isMarketingVideoProductEnabled } from '../../lib/productCapabilities';
import { propertyFormToPayload, type PropertyFormValues } from './PropertyFormModal';
import { sanitizePrice } from '../../lib/validation';
import { MarketingSubmitError } from '../../lib/userFacingErrors';

const BASE_STEPS = ['סוג עסקה', 'מיקום ומאפיינים', 'מחיר ותיאור', 'תמונות', 'סיכום'] as const;

const SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

export type MarketingPublishIntent = 'draft' | 'publish';

export type MarketingPropertyWizardSubmit = {
  form: PropertyFormValues;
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
    ? (['סוג עסקה', 'מיקום ומאפיינים', 'מחיר ותיאור', 'תמונות', 'סרטונים', 'סיכום'] as const)
    : BASE_STEPS;
  const summaryStep = STEPS.length - 1;
  const videosStep = videoEnabled ? 4 : -1;
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<PropertyFormValues>(EMPTY_FORM);
  const [gallery, setGallery] = useState<PropertyImageUploaderValue>(EMPTY_GALLERY);
  const [videos, setVideos] = useState<PropertyVideoUploaderValue>(EMPTY_VIDEOS);
  const [urlFallback, setUrlFallback] = useState('');
  const [intent, setIntent] = useState<MarketingPublishIntent>('draft');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [resumePropertyId, setResumePropertyId] = useState<string | null>(null);
  const [resumeListingId, setResumeListingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY_FORM);
    setGallery(EMPTY_GALLERY);
    setVideos(EMPTY_VIDEOS);
    setUrlFallback('');
    setIntent('draft');
    setStep(0);
    setErrors({});
    setResumePropertyId(null);
    setResumeListingId(null);
  }, [open]);

  const setField = <K extends keyof PropertyFormValues>(key: K, value: PropertyFormValues[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const validateStep = (index: number): boolean => {
    const next: Record<string, string> = {};
    if (index === 0) {
      const t = validateRequired(form.title, 'כותרת המודעה');
      if (!t.isValid) next.title = t.error!;
    }
    if (index === 1) {
      const c = validateRequired(form.city, 'עיר');
      if (!c.isValid) next.city = c.error!;
    }
    if (index === 2) {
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

  const summary = useMemo(() => {
    if (!user) return null;
    const publish = intent === 'publish';
    const payload = propertyFormToPayload(
      {
        ...form,
        featured: publish,
        visibility: publish ? 'public' : 'private',
      },
      user.id,
    );
    return payload;
  }, [form, intent, user]);

  const handleSave = async (publishIntent: MarketingPublishIntent) => {
    if (!validateStep(0) || !validateStep(1) || !validateStep(2)) {
      setStep(0);
      return;
    }
    const hasUploadErrors = gallery.items.some((i) => i.status === 'error');
    if (hasUploadErrors) {
      setErrors({ form: 'תקנו או הסירו תמונות שנכשלו לפני השמירה.' });
      setStep(3);
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        form,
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

  const residential = form.kind === 'apartment' || form.kind === 'house';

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
                value={form.kind}
                onChange={(e) => setField('kind', e.target.value as PropertyKind)}
              >
                {Object.entries(PROPERTY_KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="עיר *" value={form.city} onChange={(e) => setField('city', e.target.value)} error={errors.city} />
            <Input label="כתובת" value={form.address} onChange={(e) => setField('address', e.target.value)} />
            <Input label="שטח (מ״ר)" value={form.area_sqm} onChange={(e) => setField('area_sqm', e.target.value)} />
            <Input label="קומה" value={form.floor} onChange={(e) => setField('floor', e.target.value)} />
            {residential ? (
              <Input label="חדרים" value={form.rooms} onChange={(e) => setField('rooms', e.target.value)} />
            ) : null}
            <Input
              label="חדרי רחצה"
              value={form.bathrooms}
              onChange={(e) => setField('bathrooms', e.target.value)}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Input
              label={form.status === 'for_rent' ? 'מחיר מבוקש (₪ לחודש)' : 'מחיר מבוקש (₪)'}
              value={form.price}
              onChange={(e) => setField('price', sanitizePrice(e.target.value))}
              error={errors.price}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium">תיאור שיווקי</label>
              <textarea
                className="min-h-28 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
                placeholder="הדגישו יתרונות, סביבה ומצב הנכס"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <PropertyImageUploader
            value={gallery}
            onChange={setGallery}
            disabled={saving}
            showUrlFallback
            urlFallback={urlFallback}
            onUrlFallbackChange={setUrlFallback}
          />
        )}

        {videoEnabled && step === videosStep ? (
          <PropertyVideoUploader value={videos} onChange={setVideos} disabled={saving} />
        ) : null}

        {step === summaryStep && summary && (
          <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-4 text-sm">
            <p>
              <span className="text-muted-foreground">כותרת:</span> {form.title}
            </p>
            <p>
              <span className="text-muted-foreground">עסקה:</span>{' '}
              {PROPERTY_STATUS_LABELS[form.status as keyof typeof PROPERTY_STATUS_LABELS]}
            </p>
            <p>
              <span className="text-muted-foreground">מיקום:</span> {form.city}
              {form.address ? `, ${form.address}` : ''}
            </p>
            <p>
              <span className="text-muted-foreground">מחיר:</span> {form.price} ₪
            </p>
            <p>
              <span className="text-muted-foreground">תמונות:</span> {gallery.items.length} להעלאה
              {parseImageUrlLines(urlFallback).length
                ? ` + ${parseImageUrlLines(urlFallback).length} קישורים`
                : ''}
            </p>
            {videoEnabled ? (
              <p>
                <span className="text-muted-foreground">סרטונים:</span> {videos.items.filter((v) => v.status === 'pending').length}{' '}
                להעלאה
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => void handleSave('draft')}>
                שמירת טיוטה
              </Button>
              <Button type="button" disabled={saving} onClick={() => void handleSave('publish')}>
                <Megaphone className="h-4 w-4" />
                פרסום מודעה
              </Button>
            </div>
          </div>
        )}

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