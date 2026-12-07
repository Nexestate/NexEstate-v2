import { CalendarClock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SlidePanel } from '../ui/SlidePanel';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import { updateLease } from '../../lib/services';
import type { Lease } from '../../types/domain';

type LeaseRenewalModalProps = {
  lease: Lease | null;
  open: boolean;
  onClose: () => void;
  onRenewed: () => void;
};

function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function LeaseRenewalModal({ lease, open, onClose, onRenewed }: LeaseRenewalModalProps) {
  const [endDate, setEndDate] = useState('');
  const [rent, setRent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lease) return;
    setEndDate(addMonths(lease.end_date, 12));
    setRent(String(lease.monthly_rent ?? ''));
    setError(null);
  }, [lease]);

  const presets = useMemo(() => {
    if (!lease) return [];
    return [
      { label: '+12 חודשים', value: addMonths(lease.end_date, 12) },
      { label: '+24 חודשים', value: addMonths(lease.end_date, 24) },
    ];
  }, [lease]);

  const handleSave = async () => {
    if (!lease || !endDate) return;
    setSaving(true);
    setError(null);
    try {
      const monthly_rent = rent ? Number(rent) : undefined;
      await updateLease(lease.id, {
        end_date: endDate,
        is_active: true,
        ...(monthly_rent != null && !Number.isNaN(monthly_rent) ? { monthly_rent } : {}),
      });
      notifyEntityCreated('lease');
      onRenewed();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'שמירת חידוש נכשלה');
    } finally {
      setSaving(false);
    }
  };

  if (!lease) return null;

  return (
    <SlidePanel open={open} onClose={onClose} title="חידוש חוזה שכירות">
      <div className="space-y-5">
        <div className="rounded-2xl border border-border/80 bg-muted/25 p-4">
          <p className="font-semibold">{lease.tenant_name}</p>
          <p className="text-meta text-sm">
            {lease.property_title} · יחידה {lease.unit_number}
          </p>
          <p className="text-meta mt-2 flex items-center gap-1.5 text-sm">
            <CalendarClock className="h-4 w-4 text-warning" />
            סיום נוכחי: {new Date(lease.end_date).toLocaleDateString('he-IL')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <Button key={p.label} type="button" size="sm" variant="outline" onClick={() => setEndDate(p.value)}>
              {p.label}
            </Button>
          ))}
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium">תאריך סיום חדש</span>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium">שכ&quot;ד חודשי (אופציונלי)</span>
          <Input
            inputMode="decimal"
            value={rent}
            onChange={(e) => setRent(e.target.value)}
            placeholder="ללא שינוי אם ריק"
          />
        </label>

        {error && (
          <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <Button type="button" className="flex-1" disabled={saving} onClick={() => void handleSave()}>
            שמור חידוש
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            ביטול
          </Button>
        </div>
      </div>
    </SlidePanel>
  );
}