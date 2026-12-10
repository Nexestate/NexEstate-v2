import { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { validateRequired, validatePositiveNumber, sanitizePrice } from '../../lib/validation';
import { Gavel } from 'lucide-react';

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
  publish: true,
  deal_type: 'sale',
};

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

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setErrors({});
    }
  }, [open]);

  const set = (key: keyof AuctionFormValues, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const runSave = async (publish: boolean) => {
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
    if (publish && !form.property_id) {
      next.property_id = 'לפרסום מכרז יש לבחור נכס המאושר למכירה פומבית';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSave(true);
  };

  return (
    <Modal open={open} onClose={onClose} title="יצירת מכרז חדש">
      <form onSubmit={handleSubmit} className="space-y-3">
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
            <label className="text-sm font-medium">נכס למכרז *</label>
            <select
              className="flex h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm"
              value={form.property_id}
              onChange={(e) => set('property_id', e.target.value)}
              required={form.publish}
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
            label="מחיר סף (אם נתמך)"
            value={form.reserve_price}
            onChange={(e) => set('reserve_price', sanitizePrice(e.target.value))}
          />
          <Input
            label="תוספת מינימלית להצעה"
            value={form.min_increment}
            onChange={(e) => set('min_increment', sanitizePrice(e.target.value))}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="התחלה"
            type="datetime-local"
            value={form.starts_at}
            onChange={(e) => set('starts_at', e.target.value)}
            required
            error={errors.starts_at}
          />
          <Input
            label="סיום"
            type="datetime-local"
            value={form.ends_at}
            onChange={(e) => set('ends_at', e.target.value)}
            required
            error={errors.ends_at}
          />
        </div>
        {errors.form && <p className="text-sm text-destructive">{errors.form}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={saving}
            onClick={() => void runSave(false)}
          >
            שמירת טיוטה
          </Button>
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving ? 'שומר...' : 'פרסום מכרז'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
