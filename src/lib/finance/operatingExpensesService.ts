import { isDemoMode, isMissingRelation, requireSupabase } from '../services/serviceHelpers';

export type OperatingExpenseRow = {
  id: string;
  property_id: string;
  unit_id: string | null;
  vendor_id: string | null;
  category: string;
  amount: number;
  vat_amount: number | null;
  expense_date: string;
  payment_status: string;
  description: string | null;
};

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
    .select('id, property_id, unit_id, vendor_id, category, amount, vat_amount, expense_date, payment_status, description')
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
};

export async function createOperatingExpense(
  input: CreateOperatingExpenseInput,
): Promise<{ saved: boolean; id: string | null; messageHe: string }> {
  if (isDemoMode()) {
    return { saved: false, id: null, messageHe: 'מצב הדגמה — אין רישום הוצאה עסקית.' };
  }
  if (!input.propertyId || !input.category.trim() || !Number.isFinite(input.amount) || input.amount < 0) {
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
      payment_status: 'unpaid',
      description: input.description ?? null,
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
  if (error) throw error;
  return { saved: true, id: (data?.id as string | undefined) ?? null, messageHe: 'ההוצאה נרשמה אחרי אישור אנושי.' };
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
  const { error } = await client
    .from('operating_expenses')
    .update({ payment_status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', expenseId)
    .neq('payment_status', 'cancelled');
  if (isMissingRelation(error)) {
    return { saved: false, messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת.' };
  }
  if (error) throw error;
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
  const { error } = await client
    .from('operating_expenses')
    .update({ payment_status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', expenseId);
  if (isMissingRelation(error)) {
    return { saved: false, messageHe: 'טבלת הוצאות התפעול עדיין לא הוחלה בשרת.' };
  }
  if (error) throw error;
  return { saved: true, messageHe: 'ההוצאה בוטלה ונשמרה בהיסטוריה. לא נמחקה.' };
}
