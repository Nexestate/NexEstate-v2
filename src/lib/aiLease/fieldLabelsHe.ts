import type { AiLeaseExtendedFieldKey, AiLeaseReconcileFieldKey } from './types';

export const AI_LEASE_RECONCILE_FIELD_LABELS: Record<AiLeaseReconcileFieldKey, string> = {
  start_date: 'תאריך תחילה',
  end_date: 'תאריך סיום',
  monthly_rent: 'דמי שכירות חודשיים',
  deposit: 'פיקדון',
  include_vat: 'חיוב במע״מ',
  vat_rate: 'שיעור מע״מ',
  monthly_rent_includes_vat: 'דמי שכירות כוללים מע״מ',
};

export const AI_LEASE_EXTENDED_FIELD_LABELS: Record<AiLeaseExtendedFieldKey, string> = {
  indexation: 'הצמדה',
  renewal_options: 'אופציות הארכה',
  notice_period_days: 'הודעה מוקדמת (ימים)',
  special_terms: 'תנאים מיוחדים',
  management_fee: 'דמי ניהול',
  guarantee_amount: 'ערבות / בטוחה',
  extra_payments: 'תשלומים נוספים',
  rent_schedule: 'תקופות מחיר משתנות',
  addenda_notes: 'נספחים ושינויים',
  arnona: 'ארנונה',
  rent_per_sqm: 'מחיר למ״ר',
  payment_terms: 'מועדי תשלום',
  lease_purpose: 'מטרת השכירות',
  insurance_notes: 'ביטוח',
  parking_notes: 'חניות',
  late_interest: 'ריבית פיגורים',
  utilities_notes: 'חשמל, מים והוצאות',
};