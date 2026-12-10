import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Badge } from '../ui/Badge';
import { validateRequired, validatePositiveNumber, sanitizePrice } from '../../lib/validation';
import { formatCurrency } from '../../lib/utils';
import { Gavel, ChevronRight, ChevronLeft, Eye } from 'lucide-react';
import { liveAuctionActivationBlocked } from '../../lib/auctionLiveBidding';

export interface AuctionFormValues {
  title: string;
  description: string;
  start_price: string;
  reserve_price: string;
  min_increment: string;
  starts_at: string;
  ends_at: string;
  property_id: string;
  publish: boolean;
  deal_type: 'sale' | 'rent';
  participation_terms: string;
}

interface CreateAuctionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: AuctionFormValues) => Promise<void>;
  propertyOptions?: { id: string; title: string }[];
  loading?: boolean;
  onAddMarketingProperty?: () => void;
  onDealTypeChange?: (dealType: 'sale' | 'rent') => void;
}

const EMPTY: AuctionFormValues = {
  title: '',
  description: '',
  start_price: '',
  reserve_price: '',
  min_increment: '',
  starts_at: '',
  ends_at: '',
  property_id: '',
  publish: false,
  deal_type: 'sale',
  participation_terms: '',
};

const STEPS = [
  { id: 'details', label: 'פרטי מכרז' },
  { id: 'terms', label: 'תנאים' },
  { id: 'preview', label: 'תצוגה מקדימה' },
] as const;

export function CreateAuctionModal({
  open,
  onClose,
  onSubmit,
  propertyOptions = [],
  loading = false,
  onAddMarketingProperty,
  onDealTypeChange,
}: CreateAuctionModalProps) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setErrors({});
      setStep(0);
    }
  }, [open]);

  const set = (key: keyof AuctionFormValues, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const selectedPropertyTitle = useMemo(
    () => propertyOptions.find((p) => p.id === form.property_id)?.title,
    [propertyOptions, form.property_id],
  );

  const validateDetails = (publish: boolean) => {
    const next: Record<string, string> = {};
    const t = validateRequired(form.title, 'כותרת');
    if (!t.isValid) next.title = t.error!;
    const sp = validatePositiveNumber(form.start_price, true);
    if (!sp.isValid) next.start_price = sp.error!;
    if (!form.starts_at) next.starts_at = 'שדה חובה';
    if (!form.ends_at) next.ends_at = 'שדה חובה';
    if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) {
      next.ends_at = 'תאריך סיום חייב להיות אחרי ההתחלה';
    }
    if (form.reserve_price) {
      const rv = validatePositiveNumber(form.reserve_price, true);
      if (!rv.isValid) next.reserve_price = rv.error!;
      else if (Number(form.reserve_price) < Number(form.start_price)) {
        next.reserve_price = 'מחיר סף לא יכול להיות נמוך ממחיר הפתיחה';
      }
    }
    if (publish && !form.property_id) {
      next.property_id = 'לפרסום מכרז יש לבחור נכס המאושר למכירה פומבית';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const runSave = async (publish: boolean) => {
    if (!validateDetails(publish)) {
      setStep(0);
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...form, publish });
      setForm(EMPTY);
      onClose();
    } catch {
      setErrors({ form: 'שגיאה ביצירת המכרז' });
    } finally {
      setSaving(false);
    }
  };

  const nextStep = () => {
    if (step === 0 && !validateDetails(false)) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const dealLabel = form.deal_type === 'rent' ? 'השכרה פומבית' : 'מכירה פומבית';

  return (
    <Modal open={open} onClose={onClose} title="יצירת מכרז חדש">
      <div className="mb-4 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <Badge key={s.id} variant={i === step ? 'primary' : 'outline'}>
            {i + 1}. {s.label}
          </Badge>
        ))}
      </div>

      {liveAuctionActivationBlocked() ? (
        <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-muted-foreground">
          פרסום מכרז ייצור מכרז <strong className="font-medium text-foreground">מתוכנן</strong> בלבד. מכרז חי והגשת
          הצעות יופעלו רק לאחר השלמת תשתית האבטחה — אין לבצע מכרזים אמיתיים ב-QA.
        </p>
      ) : null}

      {step === 0 && (
        <div className="space-y-3">
          <Input
            label="כותרת"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            required
            error={errors.title}
          />
          <div className="space-y-1.5">
            <label className="text-sm font-medium">סוג מכרז</label>
            <select
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm"
              value={form.deal_type}
              onChange={(e) => {
                const v = e.target.value as 'sale' | 'rent';
                set('deal_type', v);
                onDealTypeChange?.(v);
                set('property_id', '');
              }}
            >
              <option value="sale">מכירה פומבית</option>
              <option value="rent">השכרה פומבית</option>
            </select>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground">טוען נכסים מתאימים…</p>
          ) : propertyOptions.length === 0 ? (
            <EmptyState
              icon={Gavel}
              title="אין כרגע נכסים המתאימים למכירה פומבית"
              description="פרסמו מודעת שיווק לנכס (מכירה או השכרה) ואז חזרו ליצירת מכרז."
              actionLabel={onAddMarketingProperty ? 'הוספת נכס לשיווק' : undefined}
              onAction={onAddMarketingProperty}
            />
          ) : (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">נכס למכרז</label>
              <select
                className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm"
                value={form.property_id}
                onChange={(e) => set('property_id', e.target.value)}
              >
                <option value="">בחרו נכס…</option>
                {propertyOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              {errors.property_id ? <p className="text-xs text-destructive">{errors.property_id}</p> : null}
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">תיאור</label>
            <textarea
              className="min-h-20 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="תארו את הנכס והמכרז למציעים פוטנציאליים"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="מחיר פתיחה"
              value={form.start_price}
              onChange={(e) => set('start_price', sanitizePrice(e.target.value))}
              required
              error={errors.start_price}
            />
            <Input
              label="מחיר סף (אופציונלי)"
              value={form.reserve_price}
              onChange={(e) => set('reserve_price', sanitizePrice(e.target.value))}
              error={errors.reserve_price}
            />
            <Input
              label="תוספת מינימלית להצעה"
              value={form.min_increment}
              onChange={(e) => set('min_increment', sanitizePrice(e.target.value))}
              placeholder="לדוגמה 5,000"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="מועד פתיחה"
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => set('starts_at', e.target.value)}
              required
              error={errors.starts_at}
            />
            <Input
              label="מועד סיום"
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => set('ends_at', e.target.value)}
              required
              error={errors.ends_at}
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">תנאי השתתפות</label>
            <textarea
              className="min-h-32 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
              value={form.participation_terms}
              onChange={(e) => set('participation_terms', e.target.value)}
              placeholder="לדוגמה: פיקדון, אימות זהות, זמני ביקור בנכס, דרכי תשלום"
            />
            <p className="text-xs text-muted-foreground">
              התנאים יוצגו למציעים לפני הגשת הצעה (כשתשתית ההצעות תהיה פעילה).
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            תמונות המכרז יילקחו מתמונות מודעת השיווק של הנכס שנבחר. עדכנו תמונות בכרטיס הנכס לפני הפרסום.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Eye className="h-4 w-4 text-primary" />
            תצוגה מקדימה
          </div>
          <div>
            <p className="text-lg font-bold">{form.title || '—'}</p>
            <Badge variant="outline" className="mt-1">
              {dealLabel}
            </Badge>
          </div>
          {selectedPropertyTitle ? (
            <p className="text-sm">
              <span className="text-muted-foreground">נכס: </span>
              {selectedPropertyTitle}
            </p>
          ) : (
            <p className="text-sm text-amber-600 dark:text-amber-400">לא נבחר נכס — ניתן לשמור טיוטה בלבד.</p>
          )}
          {form.description ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{form.description}</p> : null}
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p>מחיר פתיחה: {form.start_price ? formatCurrency(Number(form.start_price)) : '—'}</p>
            {form.reserve_price ? <p>מחיר סף: {formatCurrency(Number(form.reserve_price))}</p> : null}
            {form.min_increment ? <p>תוספת מינימלית: {formatCurrency(Number(form.min_increment))}</p> : null}
          </div>
          {form.participation_terms ? (
            <div>
              <p className="text-sm font-medium">תנאי השתתפות</p>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{form.participation_terms}</p>
            </div>
          ) : null}
        </div>
      )}

      {errors.form && <p className="mt-3 text-sm text-destructive">{errors.form}</p>}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {step > 0 ? (
          <Button type="button" variant="outline" className="flex-1" onClick={() => setStep((s) => s - 1)}>
            <ChevronRight className="h-4 w-4" />
            חזרה
          </Button>
        ) : (
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            ביטול
          </Button>
        )}
        {step < STEPS.length - 1 ? (
          <Button type="button" className="flex-1" onClick={nextStep}>
            המשך
            <ChevronLeft className="h-4 w-4" />
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={saving}
              onClick={() => void runSave(false)}
            >
              שמירת טיוטה
            </Button>
            <Button type="button" className="flex-1" disabled={saving} onClick={() => void runSave(true)}>
              {saving ? 'שומר...' : 'פרסום למכרז מתוכנן'}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}