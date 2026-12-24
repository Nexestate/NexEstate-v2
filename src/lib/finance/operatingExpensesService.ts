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
