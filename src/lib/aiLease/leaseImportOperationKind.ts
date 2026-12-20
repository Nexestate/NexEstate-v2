export type LeaseImportOperationKind =
  | 'new_lease'
  | 'attach_original_agreement'
  | 'enrich_existing'
  | 'import_annex'
  | 'lease_extension'
  | 'terms_change';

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
];

export function defaultOperationKind(hasExistingLease: boolean): LeaseImportOperationKind {
  return hasExistingLease ? 'enrich_existing' : 'new_lease';
}

export function preservesActiveLeasePeriod(kind: LeaseImportOperationKind): boolean {
  return (
    kind === 'attach_original_agreement' ||
    kind === 'enrich_existing' ||
    kind === 'import_annex' ||
    kind === 'terms_change'
  );
}