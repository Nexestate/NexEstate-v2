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
  isRenewLeaseRpcEnabled,
  LEASE_RENEWAL_DISABLED_MESSAGE,
} from '../../lib/leaseRenewalWrite';
import { createRenewalLease } from '../../lib/services';
import { createLeaseRenewalSigningLink } from '../../lib/services/leasesService';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import { notifyEntityCreated } from '../../contexts/QuickAddContext';
import type { Lease } from '../../types/domain';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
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
  const [requireSignature, setRequireSignature] = useState(false);
  const [signingUrl, setSigningUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const signingAvailable = isRenewLeaseRpcEnabled();

  useEffect(() => {
    if (!lease || !open) return;
    const suggested = suggestedRenewalDates(lease.end_date);
    setStartDate(suggested.start_date);
    setEndDate(suggested.end_date);
    setMonthlyRent(String(lease.monthly_rent));
    setClosePrevious(true);
    setRequireSignature(false);
    setSigningUrl(null);
  }, [lease, open]);

  if (!lease) return null;

  if (signingUrl) {
    return (
      <SlidePanel open={open} onClose={onClose} title="חידוש חוזה שכירות">
        <div className="space-y-4 text-sm" data-testid="renewal-signing-result">
          <p className="font-semibold">נוצרה טיוטת חוזה חידוש — ממתינה לחתימת השוכר</p>
          <p className="text-meta">
            החוזה החדש יופעל רק לאחר החתימה ובתחילת התקופה. החוזה הנוכחי נשאר פעיל עד אז ואינו משתנה.
          </p>
          <code dir="ltr" className="block break-all rounded-lg bg-muted/40 p-3 text-xs" data-testid="renewal-signing-url">
            {signingUrl}
          </code>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" className="flex-1" onClick={() => void navigator.clipboard?.writeText(signingUrl)}>
              העתקת קישור לחתימה
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              סגירה
            </Button>
          </div>
        </div>
      </SlidePanel>
    );
  }

  const days = daysUntilDate(lease.end_date);
  const renewalEnabled = isLeaseRenewalWriteEnabled();
  const futureStart = renewalStartIsFuture(startDate);
  const willClosePrevious = effectiveClosePrevious(closePrevious, startDate);
  const dateError = validateRenewalDateRange(startDate, endDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (dateError) {
      toast({ variant: 'error', title: 'תאריכים לא תקינים', description: dateError });
      return;
    }
    setSaving(true);
    try {
      const newLeaseId = await createRenewalLease(user.id, {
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
        close_previous: closePrevious,
        require_signature: signingAvailable && requireSignature,
      });
      notifyEntityCreated('lease');
      if (signingAvailable && requireSignature) {
        const { token } = await createLeaseRenewalSigningLink(newLeaseId);
        setSigningUrl(`${window.location.origin}/sign/${token}`);
        onRenewed?.();
        return;
      }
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
            סיום נוכחי: {new Date(lease.end_date).toLocaleDateString('he-IL')}
            {days < 0 ? ` (פג לפני ${Math.abs(days)} ימים)` : days <= 90 ? ` (עוד ${days} ימים)` : ''}
          </p>
        </div>

        {!renewalEnabled ? (
          <div className="rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-sm">
            {LEASE_RENEWAL_DISABLED_MESSAGE}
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

        <Input label='שכ"ד חודשי (₪)' value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} required />
        <Input label="תאריך התחלה" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        <Input label="תאריך סיום" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />

        {renewalEnabled && signingAvailable ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/80 p-4">
            <input
              type="checkbox"
              name="renewal-require-signature"
              className="mt-1"
              checked={requireSignature}
              onChange={(e) => setRequireSignature(e.target.checked)}
            />
            <span className="text-sm">
              שליחה לחתימת השוכר
              <span className="text-meta mt-1 block">
                תנאי החוזה הקודם (אמצעי תשלום, ערבויות, הצמדה, תנאים מיוחדים) מועתקים לטיוטה. החתימה הקודמת אינה
                מועתקת — החוזה החדש יופעל רק לאחר חתימה חדשה.
              </span>
            </span>
          </label>
        ) : null}

        {requireSignature && signingAvailable ? null : futureStart ? (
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
          <Button type="submit" className="flex-1" disabled={saving || !renewalEnabled}>
            {saving ? 'שומר...' : requireSignature && signingAvailable ? 'צור טיוטה ושלח לחתימה' : 'צור חוזה חידוש'}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            ביטול
          </Button>
        </div>
      </form>
    </SlidePanel>
  );
}