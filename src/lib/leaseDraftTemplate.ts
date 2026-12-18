import { formatBusinessDate } from './datetimeIl';
import { resolveVatRateForCharge } from './vatRates';
import type { Lease } from '../types/domain';

export type LeaseDraftKind = 'lease' | 'renewal' | 'annex';

export type LeaseDraftChangeSet = {
  newEndDate?: string;
  newMonthlyRent?: number | null;
  newDeposit?: number | null;
  notes?: string;
};

export function buildLeaseDraftText(lease: Lease, kind: LeaseDraftKind = 'lease', changes?: LeaseDraftChangeSet): string {
  const vat = resolveVatRateForCharge({
    storedRatePercent: lease.vat_rate,
    chargeDate: lease.start_date,
  });
  const vatLine =
    lease.include_vat === true
      ? `העסקה כוללת מע״מ בשיעור ${vat.ratePercent}% (${vat.source === 'stored' ? 'שיעור שמור בחוזה' : 'לפי מועד תחילת החוזה'}).`
      : 'העסקה ללא חיוב מע״מ לפי הנתונים השמורים.';

  const header =
    kind === 'renewal'
      ? 'טיוטת הארכת חוזה — מסמך עבודה פנימי'
      : kind === 'annex'
        ? 'טיוטת נספח לחוזה — מסמך עבודה פנימי'
        : 'טיוטת חוזה שכירות — מסמך עבודה פנימי';

  const extra =
    kind === 'renewal'
      ? [
          `תקופת ההארכה המוצעת מתחילה לאחר ${formatBusinessDate(lease.end_date)}.`,
          'יש לאשר מחדש שכירות, מע״מ ומועדים לפני חתימה.',
        ]
      : kind === 'annex'
        ? ['נספח זה משלים את החוזה השמור ואינו מחליף אותו.']
        : [];

  return [
    header,
    'אין במסמך זה חתימה ואין עדכון אוטומטי של החוזה השמור.',
    '',
    `נכס: ${lease.property_title ?? lease.property_id}`,
    `יחידה: ${lease.unit_number ?? lease.unit_id ?? '—'}`,
    `שוכר: ${lease.tenant_name ?? lease.tenant_id}`,
    `תחילה: ${formatBusinessDate(lease.start_date)}`,
    `סיום: ${formatBusinessDate(lease.end_date)}`,
    `שכירות חודשית רשומה: ${lease.monthly_rent.toLocaleString('he-IL')} ₪`,
    vatLine,
    lease.deposit != null ? `פיקדון: ${lease.deposit.toLocaleString('he-IL')} ₪` : 'פיקדון: לא צוין',
    lease.payment_method ? `אופן תשלום רשום: ${lease.payment_method}` : 'אופן תשלום: לא צוין',
    changes?.newEndDate ? `סיום מוצע לאחר שינוי: ${formatBusinessDate(changes.newEndDate)}` : '',
    changes?.newMonthlyRent != null ? `שכירות מוצעת לאחר שינוי: ${changes.newMonthlyRent.toLocaleString('he-IL')} ₪` : '',
    changes?.newDeposit != null ? `פיקדון מוצע לאחר שינוי: ${changes.newDeposit.toLocaleString('he-IL')} ₪` : '',
    changes?.notes ? `שינויים מבוקשים: ${changes.notes}` : '',
    ...extra,
    '',
    'יש להשלים תנאים חסרים ידנית לפני הפקה לחתימה.',
    'החוזה הקודם נשמר כגרסה ואינו מוחלף במסמך זה.',
  ]
    .filter(Boolean)
    .join('\n');
}
