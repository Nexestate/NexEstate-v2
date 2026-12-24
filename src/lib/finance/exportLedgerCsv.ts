import type { FinanceCharge, FinanceReceipt } from '../services/financeLedgerService';
import { CHARGE_CATEGORY_LABELS, CHARGE_STATUS_LABELS, PAYMENT_METHOD_LABELS, RECEIPT_STATUS_LABELS } from './ledger';

function escapeCsv(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function chargesToCsv(rows: FinanceCharge[]) {
  const header = ['תאריך לתשלום', 'תקופה', 'קטגוריה', 'תיאור', 'סכום', 'סטטוס', 'שולם', 'יתרה'];
  const lines = rows.map((c) =>
    [
      c.due_date,
      c.period_start ?? '',
      CHARGE_CATEGORY_LABELS[c.category],
      c.description,
      c.amount,
      CHARGE_STATUS_LABELS[c.status],
      c.paid_amount,
      c.remaining_amount,
    ].map(escapeCsv).join(','),
  );
  return '\ufeff' + [header.join(','), ...lines].join('\n');
}

export function receiptsToCsv(rows: FinanceReceipt[]) {
  const header = ['תאריך', 'אמצעי', 'סכום', 'סטטוס', 'שויך', 'יתרת זיכוי'];
  const lines = rows.map((r) =>
    [
      r.received_at.slice(0, 10),
      PAYMENT_METHOD_LABELS[r.method],
      r.amount,
      RECEIPT_STATUS_LABELS[r.status],
      r.allocated_amount,
      r.unallocated_amount,
    ].map(escapeCsv).join(','),
  );
  return '\ufeff' + [header.join(','), ...lines].join('\n');
}

export function tenantLedgerToCsv(charges: FinanceCharge[], receipts: FinanceReceipt[]) {
  const a = chargesToCsv(charges).split('\n').slice(1);
  const b = receiptsToCsv(receipts).split('\n').slice(1);
  return '\ufeff' + ['[חיובים]', ...a, '', '[תקבולים]', ...b].join('\n');
}

export function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}