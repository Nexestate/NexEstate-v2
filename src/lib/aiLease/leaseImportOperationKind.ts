export type LeaseImportOperationKind =
  | 'new_lease'
  | 'attach_original_agreement'
  | 'enrich_existing'
  | 'import_annex'
  | 'lease_extension'
  | 'terms_change'
  | 'tenant_replacement'
  | 'future_lease'
  | 'replace_lease'
  | 'agreed_end';

export const LEASE_IMPORT_OPERATION_OPTIONS: Array<{
  id: LeaseImportOperationKind;
  labelHe: string;
  descriptionHe: string;
}> = [
  { id: 'new_lease', labelHe: 'ייבוא חוזה חדש', descriptionHe: 'רשומה חדשה — אין חוזה פעיל מקושר.' },
  {
    id: 'attach_original_agreement',
    labelHe: 'צירוף הסכם מקורי',
    descriptionHe: 'שמירת תקופה פעילה במערכת; תאריכי המסמך ההיסטוריים לבדיקה בלבד.',
  },
  {
    id: 'enrich_existing',
    labelHe: 'השלמת מידע לחוזה קיים',
    descriptionHe: 'משלים שדות חסרים — לא מחליף תקופה פעילה אוטומטית.',
  },
  { id: 'import_annex', labelHe: 'ייבוא נספח', descriptionHe: 'שינוי ממוקד לפי תאריך תחולת נספח.' },
  { id: 'lease_extension', labelHe: 'הארכת חוזה', descriptionHe: 'מתאריך סיום או אופציה — דורש אישור מפורש.' },
  { id: 'terms_change', labelHe: 'שינוי תנאים', descriptionHe: 'שכירות, מע״מ או שטחים — ללא הנחת מימוש אופציה.' },
  {
    id: 'tenant_replacement',
    labelHe: 'החלפת שוכר',
    descriptionHe: 'שוכר חדש ביחידה תפוסה. השוכר והחוזה הקודמים נשמרים. נדרש אישור למועד סיום.',
  },
  {
    id: 'future_lease',
    labelHe: 'חוזה עתידי',
    descriptionHe: 'השיוך נשמר ומופעל במועד התחולה. השוכר הנוכחי לא מוחלף מיד.',
  },
  {
    id: 'replace_lease',
    labelHe: 'החלפת חוזה קיים',
    descriptionHe: 'חוזה חדש במקום חוזה קיים, בלי מחיקת המסמך וההיסטוריה הקודמים.',
  },
  {
    id: 'agreed_end',
    labelHe: 'סיום מוסכם',
    descriptionHe: 'סיום החוזה הקיים במועד שאושר. השוכר והיחידה נשארים מתועדים, בלי יצירת חוזה חדש.',
  },
];

export function defaultOperationKind(
  hasExistingLease: boolean,
  context?: {
    occupiedUnit?: boolean;
    differentTenant?: boolean;
    futureStart?: boolean;
    documentKind?: 'lease' | 'annex' | 'extension';
  },
): LeaseImportOperationKind {
  if (context?.documentKind === 'annex') return 'import_annex';
  if (context?.documentKind === 'extension') return 'lease_extension';
  if (context?.futureStart && context.occupiedUnit) return 'future_lease';
  if (context?.occupiedUnit && context.differentTenant) return 'tenant_replacement';
  if (hasExistingLease) return 'enrich_existing';
  return 'new_lease';
}

export function preservesActiveLeasePeriod(kind: LeaseImportOperationKind): boolean {
  return (
    kind === 'attach_original_agreement' ||
    kind === 'enrich_existing' ||
    kind === 'import_annex' ||
    kind === 'terms_change'
  );
}

export function updatesExistingLeaseRecord(kind: LeaseImportOperationKind): boolean {
  return (
    preservesActiveLeasePeriod(kind) ||
    kind === 'lease_extension' ||
    kind === 'agreed_end'
  );
}

export function createsReplacementLease(kind: LeaseImportOperationKind): boolean {
  return kind === 'tenant_replacement' || kind === 'future_lease' || kind === 'replace_lease';
}