import { isDemoMode, isMissingRelation, requireSupabase } from '../services/serviceHelpers';

export type OperatingExpenseRow = {
  id: string;
  property_id: string;
  unit_id: string | null;
  vendor_id: string | null;
  service_request_id: string | null;
  category: string;
  amount: number;
  vat_amount: number | null;
  expense_date: string;
  payment_status: string;
  description: string | null;
  document_path: string | null;
  notes: string | null;
};

export const OPERATING_EXPENSE_CATEGORIES = [
  'תחזוקה',
  'ניקיון',
  'חשמל',
  'מים',
  'ארנונה',
  'ביטוח',
  'גינון',
  'ניהול',
  'חשבונית',
  'אחר',
] as const;

export type OperatingExpensesLoad = {
  available: boolean;
  source: 'live' | 'unavailable' | 'demo';
  rows: OperatingExpenseRow[];
  messageHe: string;
};

export async function fetchOperatingExpenses(propertyIds: string[]): Promise<OperatingExpensesLoad> {
  if (isDemoMode()) {
    return {
      available: false,
      source: 'demo',
      rows: [],
      messageHe: 'מצב הדגמה — הוצאות תפעול אינן נטענות כנתוני פרודקשן.',
    };
  }
  if (propertyIds.length === 0) {
    return {
      available: true,
      source: 'live',
      rows: [],
      messageHe: 'אין נכסים מורשים לטעינת הוצאות.',
    };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('operating_expenses')
    .select(
      'id, property_id, unit_id, vendor_id, service_request_id, category, amount, vat_amount, expense_date, payment_status, description, document_path, notes',
    )
    .in('property_id', propertyIds)
    .order('expense_date', { ascending: false });
  if (isMissingRelation(error)) {
    return {
      available: false,
      source: 'unavailable',
      rows: [],
      messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת. אין להציג סכומי הדגמה כהוצאות אמיתיות.',
    };
  }
  if (error) throw error;
  return {
    available: true,
    source: 'live',
    rows: (data ?? []) as OperatingExpenseRow[],
    messageHe: 'הוצאות תפעול נטענו מהשרת לפי הרשאות הנכס.',
  };
}

export function sumOperatingExpenses(rows: OperatingExpenseRow[], propertyId?: string): number {
  return rows
    .filter((row) => !propertyId || row.property_id === propertyId)
    .filter((row) => row.payment_status !== 'cancelled')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
}

export function expenseTotalIncludingVat(row: Pick<OperatingExpenseRow, 'amount' | 'vat_amount'>): number | null {
  if (row.vat_amount == null) return null;
  return Number(row.amount || 0) + Number(row.vat_amount);
}

export function filterOperatingExpenses(
  rows: OperatingExpenseRow[],
  filters: { query?: string; status?: string; propertyId?: string; category?: string },
): OperatingExpenseRow[] {
  const query = filters.query?.trim().toLowerCase() ?? '';
  return rows.filter((row) => {
    if (filters.status && row.payment_status !== filters.status) return false;
    if (filters.propertyId && row.property_id !== filters.propertyId) return false;
    if (filters.category && row.category !== filters.category) return false;
    if (!query) return true;
    const hay = `${row.category} ${row.description ?? ''} ${row.notes ?? ''}`.toLowerCase();
    return hay.includes(query);
  });
}

export type CreateOperatingExpenseInput = {
  managerId: string;
  propertyId: string;
  unitId?: string | null;
  vendorId?: string | null;
  category: string;
  amount: number;
  vatAmount?: number | null;
  expenseDate: string;
  description?: string | null;
  notes?: string | null;
  documentPath?: string | null;
  serviceRequestId?: string | null;
  paymentStatus?: 'unpaid' | 'paid' | 'partial';
};

function invalidAmount(value: number | null | undefined): boolean {
  return value != null && (!Number.isFinite(value) || value < 0);
}

export async function createOperatingExpense(
  input: CreateOperatingExpenseInput,
): Promise<{ saved: boolean; id: string | null; messageHe: string }> {
  if (isDemoMode()) {
    return { saved: false, id: null, messageHe: 'מצב הדגמה — אין רישום הוצאה עסקית.' };
  }
  if (!input.propertyId || !input.category.trim() || !Number.isFinite(input.amount) || input.amount <= 0 ||
      invalidAmount(input.vatAmount) || !input.expenseDate) {
    return { saved: false, id: null, messageHe: 'חסרים נכס, קטגוריה או סכום תקין.' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('operating_expenses')
    .insert({
      manager_id: input.managerId,
      property_id: input.propertyId,
      unit_id: input.unitId ?? null,
      vendor_id: input.vendorId ?? null,
      category: input.category.trim(),
      amount: input.amount,
      vat_amount: input.vatAmount ?? null,
      expense_date: input.expenseDate,
      payment_status: input.paymentStatus ?? 'unpaid',
      description: input.description ?? null,
      notes: input.notes ?? null,
      document_path: input.documentPath ?? null,
      service_request_id: input.serviceRequestId ?? null,
    })
    .select('id')
    .maybeSingle();
  if (isMissingRelation(error)) {
    return {
      saved: false,
      id: null,
      messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת. החשבונית נשארת טיוטה מאושרת.',
    };
  }
  if (error?.code === '23505') return { saved: false, id: null, messageHe: 'כבר קיימת הוצאה עבור מסמך זה.' };
  if (error) throw error;
  if (!data?.id) return { saved: false, id: null, messageHe: 'לא התקבל אישור שמירה. בדקו את רשימת ההוצאות.' };
  return { saved: true, id: data.id as string, messageHe: 'ההוצאה נרשמה אחרי אישור אנושי.' };
}

export async function updateOperatingExpense(
  expenseId: string,
  patch: {
    category?: string;
    amount?: number;
    vatAmount?: number | null;
    expenseDate?: string;
    description?: string | null;
    notes?: string | null;
    unitId?: string | null;
    vendorId?: string | null;
    paymentStatus?: 'unpaid' | 'paid' | 'partial';
    documentPath?: string | null;
  },
): Promise<{ saved: boolean; messageHe: string }> {
  if (isDemoMode()) {
    return { saved: false, messageHe: 'מצב הדגמה — אין עדכון הוצאה עסקית.' };
  }
  if (!expenseId) {
    return { saved: false, messageHe: 'חסר מזהה הוצאה.' };
  }
  if (invalidAmount(patch.amount) || patch.amount === 0 || invalidAmount(patch.vatAmount)) {
    return { saved: false, messageHe: 'בדקו את סכום ההוצאה ואת המע״מ.' };
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.category != null) update.category = patch.category.trim();
  if (patch.amount != null) update.amount = patch.amount;
  if (patch.vatAmount !== undefined) update.vat_amount = patch.vatAmount;
  if (patch.expenseDate) update.expense_date = patch.expenseDate;
  if (patch.description !== undefined) update.description = patch.description;
  if (patch.notes !== undefined) update.notes = patch.notes;
  if (patch.unitId !== undefined) update.unit_id = patch.unitId;
  if (patch.vendorId !== undefined) update.vendor_id = patch.vendorId;
  if (patch.paymentStatus) update.payment_status = patch.paymentStatus;
  if (patch.documentPath !== undefined) update.document_path = patch.documentPath;
  const client = requireSupabase();
  const { data, error } = await client
    .from('operating_expenses')
    .update(update)
    .eq('id', expenseId)
    .neq('payment_status', 'cancelled').select('id').maybeSingle();
  if (isMissingRelation(error)) {
    return { saved: false, messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת.' };
  }
  if (error) throw error;
  if (!data) return { saved: false, messageHe: 'ההוצאה לא עודכנה. בדקו הרשאות וסטטוס.' };
  return { saved: true, messageHe: 'ההוצאה עודכנה.' };
}

export async function markOperatingExpensePaid(
  expenseId: string,
): Promise<{ saved: boolean; messageHe: string }> {
  if (isDemoMode()) {
    return { saved: false, messageHe: 'מצב הדגמה — אין עדכון הוצאה עסקית.' };
  }
  if (!expenseId) {
    return { saved: false, messageHe: 'חסר מזהה הוצאה.' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('operating_expenses')
    .update({ payment_status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', expenseId)
    .neq('payment_status', 'cancelled').select('id').maybeSingle();
  if (isMissingRelation(error)) {
    return { saved: false, messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת.' };
  }
  if (error) throw error;
  if (!data) return { saved: false, messageHe: 'ההוצאה לא עודכנה. בדקו הרשאות וסטטוס.' };
  return { saved: true, messageHe: 'ההוצאה סומנה כשולמה.' };
}

export async function cancelOperatingExpense(
  expenseId: string,
): Promise<{ saved: boolean; messageHe: string }> {
  if (isDemoMode()) {
    return { saved: false, messageHe: 'מצב הדגמה — אין ביטול הוצאה עסקית.' };
  }
  if (!expenseId) {
    return { saved: false, messageHe: 'חסר מזהה הוצאה.' };
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('operating_expenses')
    .update({ payment_status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', expenseId).neq('payment_status', 'cancelled').select('id').maybeSingle();
  if (isMissingRelation(error)) {
    return { saved: false, messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת.' };
  }
  if (error) throw error;
  if (!data) return { saved: false, messageHe: 'ההוצאה לא בוטלה. בדקו הרשאות וסטטוס.' };
  return { saved: true, messageHe: 'ההוצאה בוטלה ונשמרה בהיסטוריה. לא נמחקה.' };
}
