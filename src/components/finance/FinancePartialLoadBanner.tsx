import type { FinanceLedgerPart } from '../../lib/services/financeLedgerService';

const PART_LABELS: Record<FinanceLedgerPart, string> = {
  charges: 'חיובים',
  receipts: 'תקבולים',
  balance: 'יתרות ו-KPI',
  checks: 'צ׳קים',
};

type Props = {
  parts: FinanceLedgerPart[];
};

export function FinancePartialLoadBanner({ parts }: Props) {
  if (!parts.length) return null;
  const labels = parts.map((p) => PART_LABELS[p]).join(', ');
  return (
    <div
      role="status"
      className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm text-warning-foreground dark:border-warning/50 dark:bg-warning/15 dark:text-amber-100"
    >
      חלק מהנתונים נטען בהצלחה. לא ניתן לטעון: {labels}.
    </div>
  );
}