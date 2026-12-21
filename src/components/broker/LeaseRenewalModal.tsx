import { CalendarClock, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { suggestedRenewalDates } from '../../lib/leaseRenewal';
import {
  effectiveClosePrevious,
  renewalStartIsFuture,
  validateRenewalDateRange,
} from '../../lib/leaseRenewalPolicy';
import {
  isLeaseRenewalWriteEnabled,
  isRenewalFinanceCombinedAllowed,
  LEASE_RENEWAL_DISABLED_MESSAGE,
  RENEWAL_FINANCE_COMBINED_BLOCKED_MESSAGE,
} from '../../lib/leaseRenewalWrite';
import { createRenewalLease } from '../../lib/services';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import type { Lease } from '../../types/domain';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { MoneyInput } from '../ui/MoneyInput';
import { SlidePanel } from '../ui/SlidePanel';

type LeaseRenewalModalProps = {
  lease: Lease | null;
  open: boolean;
  onClose: () => void;
  onRenewed?: () => void;
};

export function LeaseRenewalModal({ lease, open, onClose, onRenewed }: LeaseRenewalModalProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [closePrevious, setClosePrevious] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lease || !open) return;
    const suggested = suggestedRenewalDates(lease.end_date);
    setStartDate(suggested.start_date);
    setEndDate(suggested.end_date);
    setMonthlyRent(String(lease.monthly_rent));
    setClosePrevious(true);
  }, [lease, open]);

  if (!lease) return null;

  const days = daysUntilDate(lease.end_date);
  const renewalEnabled = isLeaseRenewalWriteEnabled();
  const combinedAllowed = isRenewalFinanceCombinedAllowed();
  const canSubmitRenewal = renewalEnabled && combinedAllowed;
  const futureStart = renewalStartIsFuture(startDate);
  const willClosePrevious = effectiveClosePrevious(closePrevious, startDate);
  const dateError = validateRenewalDateRange(startDate, endDate);
  const basisUnverified =
    lease.include_vat === true &&
    lease.monthly_rent_amount_basis !== 'gross' &&
    lease.monthly_rent_amount_basis !== 'net';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (dateError) {
      toast({ variant: 'error', title: 'תאריכים לא תקינים', description: dateError });
      return;
    }
    setSaving(true);
    try {
      await createRenewalLease(user.id, {
        previous_lease_id: lease.id,
        property_id: lease.property_id,
        tenant_id: lease.tenant_id,
        tenant_name: lease.tenant_name,
        unit_id: lease.unit_id,
        start_date: startDate,
        end_date: endDate,
        monthly_rent: Number(monthlyRent),
        include_vat: lease.include_vat === true,
        vat_rate: lease.vat_rate ?? undefined,
        amount_includes_vat:
          lease.monthly_rent_amount_basis === 'net' ?
            false
          : lease.monthly_rent_amount_basis === 'gross' ?
            true
          : undefined,
        monthly_rent_amount_basis: basisUnverified ? 'unknown' : undefined,
        close_previous: closePrevious,
      });
      notifyEntityCreated('lease');
      toast({
        variant: 'success',
        title: 'חוזה חידוש נוצר',
        description: futureStart
          ? 'החוזה החדש נשמר כלא פעיל עד תחילת התקופה — החוזה הנוכחי נשאר פעיל ואין כפל בהכנסות.'
          : willClosePrevious
            ? 'נוצר חוזה חדש והחוזה הקודם סומן כלא פעיל — ההיסטוריה נשמרת.'
            : 'נוצר חוזה חדש. סמנו את החוזה הישן כלא פעיל כשתסיימו.',
      });
      onRenewed?.();
      onClose();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'חידוש נכשל',
        description: err instanceof Error ? err.message : 'נסו שוב',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SlidePanel open={open} onClose={onClose} title="חידוש חוזה שכירות">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl border border-border/80 bg-muted/25 p-4">
          <p className="font-semibold">{lease.tenant_name}</p>
          <p className="text-meta text-sm">
            {lease.property_title} · יחידה {lease.unit_number}
          </p>
          <p className="text-meta mt-2 flex items-center gap-1.5 text-sm">
            <CalendarClock className="h-4 w-4 text-warning" />
            סיום נוכחי: {formatBusinessDate(lease.end_date)}
            {days < 0 ? ` (פג לפני ${Math.abs(days)} ימים)` : days <= 90 ? ` (עוד ${days} ימים)` : ''}
          </p>
        </div>

        {!renewalEnabled ? (
          <div className="rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
            {LEASE_RENEWAL_DISABLED_MESSAGE}
          </div>
        ) : !combinedAllowed ? (
          <div className="rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
            {RENEWAL_FINANCE_COMBINED_BLOCKED_MESSAGE}
          </div>
        ) : (
          <div className="flex gap-3 rounded-2xl border border-primary/30 bg-primary/8 p-4 text-sm">
            <Info className="h-5 w-5 shrink-0 text-primary" />
            <p>
              נוצר <strong>חוזה חדש</strong> לתקופת החידוש. החוזה הקודם נשמר במערכת וניתן לסמן אותו כלא פעיל — ללא
              דריסת תאריכים על אותו רשומה.
            </p>
          </div>
        )}

        <MoneyInput label="דמי שכירות חודשיים" value={monthlyRent} onChange={setMonthlyRent} required />
        {basisUnverified ? (
          <p className="rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
            בסיס המע״מ של החוזה הנוכחי לא אומת. החוזה החדש יישמר באותו מצב — יש לסווג אותו (כולל / ללא מע״מ) לפני הפקת
            חיובים.
          </p>
        ) : null}
        <Input label="תאריך התחלה" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        <Input label="תאריך סיום" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />

        {futureStart ? (
          <div className="rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
            תחילת החוזה בעתיד — החוזה הנוכחי יישאר פעיל עד אז, והחוזה החדש יישמר כלא פעיל (ללא כפל בהכנסות בדשבורד).
          </div>
        ) : (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/80 p-4">
            <input
              type="checkbox"
              className="mt-1"
              checked={closePrevious}
              onChange={(e) => setClosePrevious(e.target.checked)}
            />
            <span className="text-sm">
              סמן את החוזה הנוכחי כלא פעיל לאחר יצירת החוזה החדש
              <span className="text-meta mt-1 block">
                מומלץ כשהחוזה החדש מתחיל עכשיו — שומר היסטוריה בלי כפילות פעילים.
              </span>
            </span>
          </label>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" className="flex-1" disabled={saving || !canSubmitRenewal}>
            {saving ? 'שומר...' : 'צור חוזה חידוש'}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            ביטול
          </Button>
        </div>
      </form>
    </SlidePanel>
  );
}