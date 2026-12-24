export type FinanceChargeCategory =
  | 'rent'
  | 'management_fee'
  | 'waste'
  | 'municipal_tax'
  | 'electricity'
  | 'water'
  | 'gas'
  | 'maintenance'
  | 'parking'
  | 'cleaning'
  | 'security'
  | 'custom';

export type FinancePaymentMethod =
  | 'bank_standing_order'
  | 'card_standing_order'
  | 'check'
  | 'bank_transfer'
  | 'cash'
  | 'bit'
  | 'paybox'
  | 'card'
  | 'other';

export type FinanceChargeFrequency = 'one_time' | 'monthly' | 'quarterly' | 'yearly' | 'per_sqm' | 'consumption';
export type FinanceChargeStatus = 'draft' | 'open' | 'partially_paid' | 'paid' | 'void' | 'written_off';
export type FinanceReceiptStatus = 'recorded' | 'allocated' | 'void' | 'refunded';
export type FinanceReceiptType = 'payment' | 'security_deposit' | 'direct_to_vendor';
export type FinancePayeeType = 'landlord' | 'management' | 'vendor' | 'authority';
export type FinanceCheckStatus = 'received' | 'deposited' | 'cleared' | 'bounced' | 'cancelled';

export const CHARGE_CATEGORY_LABELS: Record<FinanceChargeCategory, string> = {
  rent: 'שכירות',
  management_fee: 'דמי ניהול',
  waste: 'פינוי אשפה',
  municipal_tax: 'ארנונה',
  electricity: 'חשמל',
  water: 'מים',
  gas: 'גז',
  maintenance: 'אחזקה',
  parking: 'חניה',
  cleaning: 'ניקיון',
  security: 'שמירה',
  custom: 'אחר',
};

export const PAYMENT_METHOD_LABELS: Record<FinancePaymentMethod, string> = {
  bank_standing_order: 'הוראת קבע בנקאית',
  card_standing_order: 'הוראת קבע באשראי',
  check: 'צ׳ק',
  bank_transfer: 'העברה בנקאית',
  cash: 'מזומן',
  bit: 'Bit',
  paybox: 'PayBox',
  card: 'כרטיס אשראי',
  other: 'אחר',
};

export const CHARGE_FREQUENCY_LABELS: Record<FinanceChargeFrequency, string> = {
  one_time: 'חד-פעמי',
  monthly: 'חודשי',
  quarterly: 'רבעוני',
  yearly: 'שנתי',
  per_sqm: 'לפי מ״ר',
  consumption: 'לפי צריכה',
};

export const CHARGE_STATUS_LABELS: Record<FinanceChargeStatus, string> = {
  draft: 'טיוטה',
  open: 'פתוח',
  partially_paid: 'שולם חלקית',
  paid: 'שולם',
  void: 'בוטל',
  written_off: 'נמחק',
};

export const RECEIPT_STATUS_LABELS: Record<FinanceReceiptStatus, string> = {
  recorded: 'נרשם',
  allocated: 'שויך לחיובים',
  void: 'בוטל',
  refunded: 'הוחזר',
};

export const RECEIPT_TYPE_LABELS: Record<FinanceReceiptType, string> = {
  payment: 'תשלום',
  security_deposit: 'פיקדון / ביטחון',
  direct_to_vendor: 'שולם ישירות לספק',
};

export const PAYEE_TYPE_LABELS: Record<FinancePayeeType, string> = {
  landlord: 'בעל הנכס',
  management: 'חברת הניהול',
  vendor: 'ספק',
  authority: 'רשות',
};

export type OpenCharge = { id: string; due_date: string; remaining_amount: number };
export type AllocationLine = { charge_id: string; amount: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Oldest-due-first suggestion; the remainder stays as tenant credit. */
export function suggestFifoAllocations(charges: OpenCharge[], amount: number): AllocationLine[] {
  let left = round2(amount);
  const lines: AllocationLine[] = [];
  const sorted = [...charges]
    .filter((c) => c.remaining_amount > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id));
  for (const c of sorted) {
    if (left <= 0) break;
    const take = round2(Math.min(left, c.remaining_amount));
    lines.push({ charge_id: c.id, amount: take });
    left = round2(left - take);
  }
  return lines;
}

export type AllocationCheck = { ok: true; allocated: number; credit: number } | { ok: false; error: string };

export function validateAllocations(
  charges: OpenCharge[],
  lines: AllocationLine[],
  receiptAmount: number,
): AllocationCheck {
  if (!(receiptAmount > 0)) return { ok: false, error: 'יש להזין סכום חיובי' };
  const byId = new Map(charges.map((c) => [c.id, c]));
  let total = 0;
  for (const l of lines) {
    if (!(l.amount > 0)) return { ok: false, error: 'סכום שיוך חייב להיות חיובי' };
    const c = byId.get(l.charge_id);
    if (!c) return { ok: false, error: 'חיוב לא נמצא' };
    if (round2(l.amount) > round2(c.remaining_amount)) return { ok: false, error: 'השיוך גבוה מיתרת החיוב' };
    total = round2(total + l.amount);
  }
  if (total > round2(receiptAmount)) return { ok: false, error: 'סך השיוכים גבוה מסכום התקבול' };
  return { ok: true, allocated: total, credit: round2(receiptAmount - total) };
}

export type VatBreakdown = { net: number; vat: number; gross: number };

export function vatBreakdown(amount: number, vatRate: number | null | undefined, basis: 'net' | 'gross'): VatBreakdown {
  const rate = vatRate && vatRate > 0 ? vatRate / 100 : 0;
  if (basis === 'gross') {
    const net = round2(amount / (1 + rate));
    return { net, vat: round2(amount - net), gross: round2(amount) };
  }
  const vat = round2(amount * rate);
  return { net: round2(amount), vat, gross: round2(amount + vat) };
}

const FINANCE_ERRORS: Record<string, string> = {
  finance_over_allocation: 'השיוך גבוה מיתרת החיוב',
  finance_allocation_exceeds_receipt: 'סך השיוכים גבוה מסכום התקבול',
  finance_charge_not_owned: 'החיוב אינו שייך לחשבונך',
  finance_charge_not_payable: 'לא ניתן לשייך לחיוב שבוטל',
  finance_charge_other_tenant: 'החיוב שייך לשוכר אחר',
  finance_receipt_not_owned: 'התקבול אינו שייך לחשבונך',
  finance_receipt_not_allocatable: 'לא ניתן לשייך תקבול זה',
  finance_only_payments_allocate: 'פיקדון או תשלום לספק אינם משויכים לחיובים',
  finance_void_reason_required: 'יש לציין סיבת ביטול',
  finance_invalid_amount: 'סכום לא תקין',
  finance_invalid_period: 'תקופה לא תקינה (עד 36 חודשים)',
  finance_lease_not_owned: 'החוזה אינו שייך לחשבונך',
  finance_lease_without_rent: 'לחוזה אין דמי שכירות חודשיים',
  finance_tenant_not_owned: 'השוכר אינו שייך לחשבונך',
  finance_property_not_owned: 'הנכס אינו שייך לחשבונך',
  finance_rent_vat_basis_required: 'יש לציין אם דמי השכירות בחוזה כוללים מע״מ',
  finance_charge_has_allocations: 'לא ניתן לבטל או להקטין חיוב ששולם — בטלו קודם את התקבול',
};

function financeErrorRaw(err: unknown): { message: string; code?: string } {
  if (err && typeof err === 'object' && 'message' in err) {
    const e = err as { message: string; code?: string };
    return { message: e.message ?? '', code: e.code };
  }
  const message = String(err ?? '');
  return { message };
}

export function financeErrorMessage(err: unknown): string {
  const { message: msg, code } = financeErrorRaw(err);
  const financeKey = Object.keys(FINANCE_ERRORS).find((k) => msg.includes(k));
  if (financeKey) return FINANCE_ERRORS[financeKey];
  if (code === '42501' || /permission denied/i.test(msg)) {
    return 'אין הרשאה לטעון נתוני כספים. פנו למנהל המערכת.';
  }
  if (code === '42P01' || /relation.*does not exist/i.test(msg)) {
    return 'מודול הכספים לא מעודכן בשרת. פנו למנהל המערכת.';
  }
  if (code === 'FINANCE_LEDGER_WRITES_DISABLED' || /כתיבת כרטסת פיננסית כבויה/.test(msg)) {
    return 'כתיבת כרטסת פיננסית כבויה עד אישור נפרד. הצפייה ביתרות נשארת זמינה.';
  }
  return 'לא ניתן לטעון נתוני כספים כעת. נסו שוב.';
}

/** Admin-only technical detail (no secrets). */
export function financeErrorDiagnostics(err: unknown, action: string): string {
  const { message: msg, code } = financeErrorRaw(err);
  const at = new Date().toISOString();
  const req = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : 'local';
  return [
    `פעולה: ${action}`,
    `זמן: ${at}`,
    `מזהה: ${req}`,
    code ? `קוד: ${code}` : null,
    `מקור: ${msg.slice(0, 280)}`,
  ]
    .filter(Boolean)
    .join('\n');
}
