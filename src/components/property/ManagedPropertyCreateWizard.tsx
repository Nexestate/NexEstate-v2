import { Building2, Save } from 'lucide-react';
import { DirectionalChevron } from '../ui/DirectionalIcon';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PROPERTY_KIND_LABELS } from '../../lib/constants';
import {
  embedManagedMeta,
  validateManagedMeta,
  type ManagedPropertyMeta,
} from '../../lib/managedPropertyMeta';
import { PERMISSION_LABELS, type PermissionLevel } from '../../lib/permissions';
import { validatePositiveNumber, validateRequired } from '../../lib/validation';
import type { PropertyKind, PropertyStatus } from '../../types';
import type { PropertyInsert } from '../../lib/services/propertiesService';
import type { PropertyWithUnits } from '../../types/domain';
import { resolveManagedMeta, stripManagedMeta } from '../../lib/managedPropertyMeta';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ProcessFlowSteps } from '../ui/ProcessFlowSteps';
import {
  PropertyImageUploader,
  type PropertyImageUploaderValue,
} from '../ui/PropertyImageUploader';

const DRAFT_KEY = 'nexestate.managedPropertyWizard.v1';

const STEPS = [
  'פרטים כלליים',
  'סוג ומבנה',
  'ניהול ותפוסה',
  'פיננסים',
  'גישה והרשאות',
  'סיכום',
] as const;

export type ManagedPropertyAccessRow = {
  email: string;
  permission: PermissionLevel;
  intendedRole: 'owner' | 'manager' | 'partner';
};

export type ManagedPropertyWizardValues = {
  title: string;
  city: string;
  address: string;
  description: string;
  imageUrlsText: string;
  kind: PropertyKind;
  area_sqm: string;
  total_floors: string;
  floor: string;
  rooms: string;
  bathrooms: string;
  parking_spots: string;
  year_built: string;
  plannedUnits: string;
  elevators: string;
  sharedAreasSqm: string;
  managementStatus: ManagedPropertyMeta['managementStatus'];
  operationalStatus: ManagedPropertyMeta['operationalStatus'];
  occupancyTargetPercent: string;
  estimatedValue: string;
  expectedMonthlyRent: string;
  managementFeeMonthly: string;
  vatMode: ManagedPropertyMeta['vatMode'];
  ownerNote: string;
  accessRows: ManagedPropertyAccessRow[];
  accessNotes: string;
  /** Legacy column `properties.status` — does not publish marketing when private + not featured. */
  legacySchemaStatus: PropertyStatus;
};

const EMPTY: ManagedPropertyWizardValues = {
  title: '',
  city: '',
  address: '',
  description: '',
  imageUrlsText: '',
  kind: 'apartment',
  area_sqm: '',
  total_floors: '',
  floor: '',
  rooms: '',
  bathrooms: '',
  parking_spots: '',
  year_built: '',
  plannedUnits: '',
  elevators: '',
  sharedAreasSqm: '',
  managementStatus: 'onboarding',
  operationalStatus: 'operating',
  occupancyTargetPercent: '',
  estimatedValue: '',
  expectedMonthlyRent: '',
  managementFeeMonthly: '',
  vatMode: 'including',
  ownerNote: '',
  accessRows: [],
  accessNotes: '',
  legacySchemaStatus: 'rented',
};

const SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm';

function isResidential(kind: PropertyKind) {
  return kind === 'apartment' || kind === 'house';
}

function numOrNull(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function managedWizardToInsert(
  values: ManagedPropertyWizardValues,
  brokerId: string,
): PropertyInsert {
  const imageUrls = values.imageUrlsText
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);

  const meta: ManagedPropertyMeta = {
    marketingStatus: 'none',
    legacySchemaStatus:
      values.legacySchemaStatus === 'for_rent' || values.legacySchemaStatus === 'for_sale'
        ? values.legacySchemaStatus
        : 'rented',
    managementStatus: values.managementStatus,
    operationalStatus: values.operationalStatus,
    estimatedValue: numOrNull(values.estimatedValue),
    expectedMonthlyRent: numOrNull(values.expectedMonthlyRent),
    managementFeeMonthly: numOrNull(values.managementFeeMonthly),
    vatMode: values.vatMode,
    plannedUnits: numOrNull(values.plannedUnits),
    elevators: numOrNull(values.elevators),
    sharedAreasSqm: numOrNull(values.sharedAreasSqm),
    ownerNote: values.ownerNote.trim() || undefined,
    imageUrls: imageUrls.length ? imageUrls : undefined,
    occupancyTargetPercent: numOrNull(values.occupancyTargetPercent),
    accessNotes: values.accessNotes.trim() || undefined,
  };

  const price =
    numOrNull(values.estimatedValue) ??
    numOrNull(values.expectedMonthlyRent) ??
    1;

  const validated = validateManagedMeta(meta);
  if (!validated.ok) {
    throw new Error(validated.reason);
  }

  return {
    title: values.title.trim(),
    kind: values.kind,
    status: values.legacySchemaStatus,
    visibility: 'private',
    price,
    city: values.city.trim(),
    address: values.address.trim(),
    rooms: isResidential(values.kind) ? numOrNull(values.rooms) : null,
    bathrooms: numOrNull(values.bathrooms),
    area_sqm: numOrNull(values.area_sqm),
    floor: numOrNull(values.floor),
    total_floors: numOrNull(values.total_floors),
    parking_spots: numOrNull(values.parking_spots),
    year_built: numOrNull(values.year_built),
    description: embedManagedMeta(values.description.trim(), meta),
    managed_meta: meta as unknown as Record<string, unknown>,
    featured: false,
    broker_id: brokerId,
  };
}

export function propertyToWizardValues(property: PropertyWithUnits): ManagedPropertyWizardValues {
  const row = property as PropertyWithUnits & { managed_meta?: ManagedPropertyMeta };
  const meta =
    resolveManagedMeta(property.description, row.managed_meta) ?? undefined;
  const desc = stripManagedMeta(property.description);
  const ext = property as PropertyWithUnits & {
    total_floors?: number | null;
    parking_spots?: number | null;
    year_built?: number | null;
  };
  return {
    ...EMPTY,
    title: property.title,
    city: property.city,
    address: property.address ?? '',
    description: desc,
    imageUrlsText: (meta?.imageUrls ?? []).join('\n'),
    kind: (property.kind as PropertyKind) ?? 'apartment',
    area_sqm: property.area_sqm != null ? String(property.area_sqm) : '',
    total_floors: ext.total_floors != null ? String(ext.total_floors) : '',
    floor: property.floor != null ? String(property.floor) : '',
    rooms: property.rooms != null ? String(property.rooms) : '',
    bathrooms: property.bathrooms != null ? String(property.bathrooms) : '',
    parking_spots: ext.parking_spots != null ? String(ext.parking_spots) : '',
    year_built: ext.year_built != null ? String(ext.year_built) : '',
    plannedUnits: meta?.plannedUnits != null ? String(meta.plannedUnits) : '',
    elevators: meta?.elevators != null ? String(meta.elevators) : '',
    sharedAreasSqm: meta?.sharedAreasSqm != null ? String(meta.sharedAreasSqm) : '',
    managementStatus: meta?.managementStatus ?? 'active',
    operationalStatus: meta?.operationalStatus ?? 'operating',
    occupancyTargetPercent:
      meta?.occupancyTargetPercent != null ? String(meta.occupancyTargetPercent) : '',
    estimatedValue: meta?.estimatedValue != null ? String(meta.estimatedValue) : '',
    expectedMonthlyRent: meta?.expectedMonthlyRent != null ? String(meta.expectedMonthlyRent) : '',
    managementFeeMonthly: meta?.managementFeeMonthly != null ? String(meta.managementFeeMonthly) : '',
    vatMode: meta?.vatMode ?? 'including',
    ownerNote: meta?.ownerNote ?? '',
    accessNotes: meta?.accessNotes ?? '',
    legacySchemaStatus: (meta?.legacySchemaStatus ??
      (property.status as PropertyStatus)) as PropertyStatus,
    accessRows: [],
  };
}

export type ManagedPropertyWizardMedia = {
  gallery: PropertyImageUploaderValue;
  urlFallback: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  mode?: 'create' | 'edit';
  propertyId?: string;
  onSubmit: (values: ManagedPropertyWizardValues, media: ManagedPropertyWizardMedia) => Promise<string | void>;
};

export function ManagedPropertyCreateWizard({
  open,
  onClose,
  mode = 'create',
  onSubmit,
  initialValues,
}: Props & { initialValues?: ManagedPropertyWizardValues }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ManagedPropertyWizardValues>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [gallery, setGallery] = useState<PropertyImageUploaderValue>({ items: [], primaryIndex: 0 });
  const [urlFallback, setUrlFallback] = useState('');

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialValues) {
      setForm(initialValues);
    } else {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<ManagedPropertyWizardValues>;
          setForm({ ...EMPTY, ...parsed, accessRows: parsed.accessRows ?? [] });
        } else {
          setForm(EMPTY);
        }
      } catch {
        setForm(EMPTY);
      }
    }
    setStep(0);
    setErrors({});
    setGallery({ items: [], primaryIndex: 0 });
    setUrlFallback('');
  }, [open, mode, initialValues]);

  const setField = <K extends keyof ManagedPropertyWizardValues>(
    key: K,
    value: ManagedPropertyWizardValues[K],
  ) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const saveDraft = () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  };

  const clearDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
  };

  const validateStep = (index: number): boolean => {
    const next: Record<string, string> = {};
    if (index === 0) {
      const t = validateRequired(form.title, 'שם הנכס');
      if (!t.isValid) next.title = t.error!;
      const c = validateRequired(form.city, 'עיר');
      if (!c.isValid) next.city = c.error!;
    }
    if (index === 3) {
      if (form.estimatedValue) {
        const ev = validatePositiveNumber(form.estimatedValue, true);
        if (!ev.isValid) next.estimatedValue = ev.error!;
      }
      if (form.expectedMonthlyRent) {
        const r = validatePositiveNumber(form.expectedMonthlyRent, true);
        if (!r.isValid) next.expectedMonthlyRent = r.error!;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    saveDraft();
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const goBack = () => setStep((s) => Math.max(s - 1, 0));

  const summaryMeta = useMemo(() => managedWizardToInsert(form, 'preview'), [form]);

  const handleCreate = async () => {
    if (!validateStep(0)) {
      setStep(0);
      return;
    }
    setSaving(true);
    try {
      const hasUploadErrors = gallery.items.some((i) => i.status === 'error');
      if (hasUploadErrors) {
        setErrors({ form: 'תקנו או הסירו תמונות שנכשלו לפני השמירה.' });
        setStep(0);
        return;
      }
      const result = await onSubmit(form, { gallery, urlFallback });
      if (mode === 'create') {
        clearDraft();
        onClose();
        if (typeof result === 'string') navigate(`/broker/properties/${result}?tab=units`);
      } else {
        onClose();
      }
    } catch (e) {
      setErrors({ form: (e as Error).message || 'יצירת הנכס נכשלה' });
    } finally {
      setSaving(false);
    }
  };

  const addAccessRow = () => {
    setForm((f) => ({
      ...f,
      accessRows: [...f.accessRows, { email: '', permission: 'view', intendedRole: 'partner' }],
    }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'edit' ? 'עריכת נכס מנוהל' : 'הוספת נכס מנוהל'}
      size="xl"
      closeOnBackdrop={!saving}
    >
      <div className="space-y-6">
        <ProcessFlowSteps activeIndex={step} steps={STEPS.map((title) => ({ title }))} />

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="שם הנכס *" value={form.title} onChange={(e) => setField('title', e.target.value)} error={errors.title} />
            <Input label="עיר *" value={form.city} onChange={(e) => setField('city', e.target.value)} error={errors.city} />
            <Input label="כתובת" className="sm:col-span-2" value={form.address} onChange={(e) => setField('address', e.target.value)} />
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-medium">תיאור</label>
              <textarea
                className="min-h-24 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <PropertyImageUploader
                value={gallery}
                onChange={setGallery}
                disabled={saving}
                showUrlFallback
                urlFallback={urlFallback}
                onUrlFallbackChange={setUrlFallback}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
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
            <Input label="שטח (מ״ר)" value={form.area_sqm} onChange={(e) => setField('area_sqm', e.target.value)} />
            <Input label="קומות בבניין" value={form.total_floors} onChange={(e) => setField('total_floors', e.target.value)} />
            <Input label="קומה" value={form.floor} onChange={(e) => setField('floor', e.target.value)} />
            <Input label="יחידות מתוכננות" value={form.plannedUnits} onChange={(e) => setField('plannedUnits', e.target.value)} />
            {isResidential(form.kind) ? (
              <Input label="חדרים" value={form.rooms} onChange={(e) => setField('rooms', e.target.value)} />
            ) : null}
            <Input label="חניות" value={form.parking_spots} onChange={(e) => setField('parking_spots', e.target.value)} />
            <Input label="מעליות" value={form.elevators} onChange={(e) => setField('elevators', e.target.value)} />
            <Input label="שטחים משותפים (מ״ר)" value={form.sharedAreasSqm} onChange={(e) => setField('sharedAreasSqm', e.target.value)} />
            <Input label="שנת בנייה" value={form.year_built} onChange={(e) => setField('year_built', e.target.value)} />
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">סטטוס ניהול</label>
              <select
                className={SELECT_CLASS}
                value={form.managementStatus}
                onChange={(e) =>
                  setField('managementStatus', e.target.value as ManagedPropertyMeta['managementStatus'])
                }
              >
                <option value="onboarding">קליטה</option>
                <option value="setup">הקמה</option>
                <option value="active">פעיל</option>
                <option value="maintenance">תחזוקה</option>
                <option value="inactive">לא פעיל</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">סטטוס תפעול</label>
              <select
                className={SELECT_CLASS}
                value={form.operationalStatus}
                onChange={(e) =>
                  setField('operationalStatus', e.target.value as ManagedPropertyMeta['operationalStatus'])
                }
              >
                <option value="operating">בתפעול</option>
                <option value="renovation">שיפוץ</option>
                <option value="marketing_only">שיווק בלבד (לא מנוהל)</option>
              </select>
            </div>
            <Input
              label="יעד תפוסה (%)"
              value={form.occupancyTargetPercent}
              onChange={(e) => setField('occupancyTargetPercent', e.target.value)}
            />
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-medium">סטטוס בסכימה (legacy)</label>
              <select
                className={SELECT_CLASS}
                value={form.legacySchemaStatus}
                onChange={(e) => setField('legacySchemaStatus', e.target.value as PropertyStatus)}
              >
                <option value="rented">נכס מנוךל בפורטפוליו (ללא פרסום אוטומטי)</option>
                <option value="for_rent">for_rent — לשימוש פנימי / תאימות</option>
                <option value="for_sale">for_sale — לשימוש פנימי בלבד</option>
                <option value="sold">sold</option>
              </select>
              <p className="text-xs text-muted-foreground">
                שדה עמודת DB בלבד. פרסום ציבורי רק דרך מודעת שיווק מפורשת. נכס מנוהל נשמר פרטי (visibility: private).
              </p>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="שווי משוער (₪)"
              value={form.estimatedValue}
              onChange={(e) => setField('estimatedValue', e.target.value)}
              error={errors.estimatedValue}
            />
            <Input
              label="שכירות חודשית צפויה (₪)"
              value={form.expectedMonthlyRent}
              onChange={(e) => setField('expectedMonthlyRent', e.target.value)}
              error={errors.expectedMonthlyRent}
            />
            <Input
              label="דמי ניהול חודשיים (₪)"
              value={form.managementFeeMonthly}
              onChange={(e) => setField('managementFeeMonthly', e.target.value)}
            />
            <div className="space-y-1.5">
              <label className="text-sm font-medium">מע״מ (להערכות בלבד)</label>
              <select
                className={SELECT_CLASS}
                value={form.vatMode}
                onChange={(e) => setField('vatMode', e.target.value as ManagedPropertyMeta['vatMode'])}
              >
                <option value="including">כולל מע״מ</option>
                <option value="excluding">לפני מע״מ</option>
                <option value="exempt">פטור</option>
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-medium">הערות בעלים / פיננסיות</label>
              <textarea
                className="min-h-20 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={form.ownerNote}
                onChange={(e) => setField('ownerNote', e.target.value)}
              />
            </div>
            <p className="sm:col-span-2 text-xs text-amber-600 dark:text-amber-400">
              הערכים אינם יוצרים חיובים אוטומטיים — רק תיעוד למסך הנכס.
            </p>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            {form.accessRows.map((row, idx) => (
              <div key={idx} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
                <Input
                  label="אימייל"
                  value={row.email}
                  onChange={(e) => {
                    const rows = [...form.accessRows];
                    rows[idx] = { ...row, email: e.target.value };
                    setField('accessRows', rows);
                  }}
                />
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">הרשאה</label>
                  <select
                    className={SELECT_CLASS}
                    value={row.permission}
                    onChange={(e) => {
                      const rows = [...form.accessRows];
                      rows[idx] = { ...row, permission: e.target.value as PermissionLevel };
                      setField('accessRows', rows);
                    }}
                  >
                    {Object.entries(PERMISSION_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">תפקיד מיועד</label>
                  <select
                    className={SELECT_CLASS}
                    value={row.intendedRole}
                    onChange={(e) => {
                      const rows = [...form.accessRows];
                      rows[idx] = {
                        ...row,
                        intendedRole: e.target.value as ManagedPropertyAccessRow['intendedRole'],
                      };
                      setField('accessRows', rows);
                    }}
                  >
                    <option value="owner">בעלים</option>
                    <option value="manager">מנהל</option>
                    <option value="partner">שותף</option>
                  </select>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={addAccessRow}>
              הוסף גישה
            </Button>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">הערות הרשאות</label>
              <textarea
                className="min-h-16 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={form.accessNotes}
                onChange={(e) => setField('accessNotes', e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4 rounded-2xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary">
                <Building2 className="h-6 w-6" />
              </span>
              <div>
                <p className="font-semibold">{form.title || '—'}</p>
                <p className="text-sm text-muted-foreground">
                  {form.city} · {PROPERTY_KIND_LABELS[form.kind]} · פרטי (מנוהל)
                </p>
              </div>
            </div>
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li>כתובת: {form.address || '—'}</li>
              <li>שווי / שכירות צפויה: {summaryMeta.price} ₪ (שדה מחיר פנימי)</li>
              <li>הזמנות גישה: {form.accessRows.filter((r) => r.email.trim()).length}</li>
            </ul>
            {errors.form ? <p className="text-sm text-destructive">{errors.form}</p> : null}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={saveDraft} className="gap-2">
            <Save className="h-4 w-4" />
            שמור טיוטה
          </Button>
          <div className="flex gap-2">
            {step > 0 ? (
              <Button type="button" variant="outline" onClick={goBack} disabled={saving}>
                <DirectionalChevron direction="back" className="h-4 w-4" />
                הקודם
              </Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={goNext}>
                הבא
                <DirectionalChevron direction="forward" className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" onClick={() => void handleCreate()} disabled={saving}>
                {saving
                  ? mode === 'edit'
                    ? 'שומר...'
                    : 'יוצר נכס...'
                  : mode === 'edit'
                    ? 'שמירת שינויים'
                    : 'יצירת נכס מנוהל'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}