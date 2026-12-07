import { CalendarClock, Info } from 'lucide-react';
import { Button } from '../ui/Button';
import { SlidePanel } from '../ui/SlidePanel';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { daysUntilDate } from '../../lib/brokerDashboardInsights';
import type { Lease } from '../../types/domain';

type LeaseRenewalModalProps = {
  lease: Lease | null;
  open: boolean;
  onClose: () => void;
  /** @deprecated חידוש בכתיבה לחוזה קיים מושבת — ללא שינוי DB */
  onRenewed?: () => void;
};

export function LeaseRenewalModal({ lease, open, onClose }: LeaseRenewalModalProps) {
  const { openQuickAdd } = useQuickAdd();

  if (!lease) return null;

  const days = daysUntilDate(lease.end_date);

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
            {days < 0 ? ` (פג לפני ${Math.abs(days)} ימים)` : days <= 90 ? ` (עוד ${days} ימים)` : ''}
          </p>
        </div>

        <div className="flex gap-3 rounded-2xl border border-warning/35 bg-warning/10 p-4 text-sm">
          <Info className="h-5 w-5 shrink-0 text-warning" />
          <p>
            עדכון תאריך סיום ישירות בחוזה הקיים אינו זמין בשלב זה — כדי לשמור היסטוריה, חתימות ותשלומים.
            השלב הבא: יצירת <strong>חוזה חדש</strong> לתקופת חידוש וסגירת החוזה הישן ידנית. אין שינוי אוטומטי
            בפרודקשן.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="flex-1"
            onClick={() => {
              openQuickAdd('lease', { propertyId: lease.property_id });
              onClose();
            }}
          >
            פתח יצירת חוזה חדש
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            סגור
          </Button>
        </div>
      </div>
    </SlidePanel>
  );
}