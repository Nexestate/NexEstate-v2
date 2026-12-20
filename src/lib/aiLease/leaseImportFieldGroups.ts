import type { AiLeaseExtractionFields } from './types';

export type LeaseImportFieldGroup = {
  id: string;
  titleHe: string;
  keys: Array<{ key: keyof AiLeaseExtractionFields; labelHe: string; critical?: boolean }>;
};

export const LEASE_IMPORT_FIELD_GROUPS: LeaseImportFieldGroup[] = [
  {
    id: 'tenant',
    titleHe: 'פרטי השוכר',
    keys: [],
  },
  {
    id: 'landlord',
    titleHe: 'פרטי המשכיר ומורשי חתימה',
    keys: [
      { key: 'landlord_name', labelHe: 'משכיר' },
      { key: 'landlord_contact_name', labelHe: 'איש קשר משכיר' },
      { key: 'landlord_signatory_name', labelHe: 'מורשה חתימה משכיר' },
      { key: 'landlord_company_number', labelHe: 'ח.פ. משכיר' },
      { key: 'landlord_phone', labelHe: 'טלפון משכיר' },
      { key: 'landlord_email', labelHe: 'דוא״ל משכיר' },
      { key: 'landlord_address', labelHe: 'כתובת משכיר' },
      { key: 'guarantor_name', labelHe: 'ערב' },
      { key: 'signatory_name', labelHe: 'מורשה חתימה (בגוף החוזה)' },
    ],
  },
  {
    id: 'property',
    titleHe: 'נכס ויחידה',
    keys: [
      { key: 'property_address', labelHe: 'כתובת הנכס', critical: true },
      { key: 'property_city', labelHe: 'עיר' },
      { key: 'building_name', labelHe: 'בניין' },
      { key: 'unit_number', labelHe: 'מספר יחידה', critical: true },
      { key: 'floor', labelHe: 'קומה' },
      { key: 'cadastral_gush', labelHe: 'מספר גוש' },
      { key: 'cadastral_plots', labelHe: 'חלקות' },
      { key: 'net_area_sqm', labelHe: 'שטח נטו', critical: true },
      { key: 'gross_area_sqm', labelHe: 'שטח ברוטו' },
      { key: 'shared_area_sqm', labelHe: 'שטחים משותפים' },
      { key: 'rent_area_sqm', labelHe: 'שטח לחישוב שכירות' },
      { key: 'lease_purpose', labelHe: 'מטרת השכירות' },
      { key: 'parking_notes', labelHe: 'חניות' },
      { key: 'storage_notes', labelHe: 'מחסן' },
    ],
  },
  {
    id: 'term',
    titleHe: 'תקופת החוזה',
    keys: [
      { key: 'start_date', labelHe: 'תחילת שכירות', critical: true },
      { key: 'end_date', labelHe: 'סיום שכירות', critical: true },
      { key: 'signature_date', labelHe: 'תאריך חתימה' },
      { key: 'lease_duration', labelHe: 'תקופת החוזה' },
      { key: 'handover_date', labelHe: 'מסירת מפתחות' },
      { key: 'notice_period_days', labelHe: 'הודעה מוקדמת (ימים)' },
      { key: 'renewal_options', labelHe: 'אופציות והארכות' },
      { key: 'option_conditions', labelHe: 'תנאי אופציה' },
      { key: 'option_notice_deadline', labelHe: 'מועד הודעה לאופציה' },
    ],
  },
  {
    id: 'financial',
    titleHe: 'שטחים ודמי שכירות',
    keys: [
      { key: 'rent_per_sqm', labelHe: 'מחיר למ״ר' },
      { key: 'monthly_rent', labelHe: 'דמי שכירות חודשיים', critical: true },
      { key: 'annual_rent', labelHe: 'דמי שכירות שנתיים' },
      { key: 'deposit', labelHe: 'פיקדון' },
      { key: 'payment_day', labelHe: 'יום תשלום' },
      { key: 'payment_frequency', labelHe: 'תדירות תשלום' },
      { key: 'payment_terms', labelHe: 'מועדי תשלום' },
      { key: 'arnona', labelHe: 'ארנונה' },
      { key: 'utilities_notes', labelHe: 'חשמל ומים' },
    ],
  },
  {
    id: 'vat',
    titleHe: 'מע״מ',
    keys: [
      { key: 'vat_display', labelHe: 'אופן חיוב המע״מ' },
      { key: 'include_vat', labelHe: 'חיוב במע״מ' },
      { key: 'vat_rate', labelHe: 'שיעור המע״מ' },
    ],
  },
  {
    id: 'escalation',
    titleHe: 'מדרגות מחיר והצמדות',
    keys: [
      { key: 'rent_schedule', labelHe: 'מדרגות / לוח שכירות' },
      { key: 'indexation', labelHe: 'הצמדה' },
      { key: 'index_base', labelHe: 'מדד בסיס' },
      { key: 'discounts', labelHe: 'הנחות' },
    ],
  },
  {
    id: 'guarantee',
    titleHe: 'ערבויות וביטוחים',
    keys: [
      { key: 'guarantee_amount', labelHe: 'ערבות' },
      { key: 'guarantee_terms', labelHe: 'תנאי ערבות' },
      { key: 'guarantee_expiry', labelHe: 'תוקף ערבות' },
      { key: 'promissory_note', labelHe: 'שטר חוב' },
      { key: 'insurance_notes', labelHe: 'ביטוחים' },
      { key: 'insurance_expiry', labelHe: 'תוקף ביטוח' },
      { key: 'personal_guarantee', labelHe: 'ערבות אישית' },
    ],
  },
  {
    id: 'legal',
    titleHe: 'תנאים משפטיים',
    keys: [
      { key: 'special_terms', labelHe: 'תנאים מיוחדים' },
      { key: 'early_exit_terms', labelHe: 'יציאה מוקדמת' },
      { key: 'maintenance_terms', labelHe: 'תחזוקה' },
      { key: 'usage_restrictions', labelHe: 'מגבלות שימוש' },
      { key: 'addenda_notes', labelHe: 'נספחים והערות' },
    ],
  },
];

export const LEASE_IMPORT_CRITICAL_KEYS: Array<keyof AiLeaseExtractionFields> = [
  'start_date',
  'monthly_rent',
  'property_address',
  'unit_number',
  'net_area_sqm',
];