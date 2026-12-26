import type { PropertyKind, PropertyStatus, UserRole } from '../types';
import type { SigningStatus } from '../types/domain';
import { ROLE_LABELS } from './roles';

export { ROLE_LABELS };

export const DEAL_TYPE_LABELS: Record<string, string> = {
  sale: 'מכירה',
  purchase: 'רכישה',
  rent: 'השכרה',
  investment: 'השקעה',
  long_term_rent: 'שכירות ארוכת טווח',
  business: 'עסקי',
  other: 'אחר',
};

export const AGREEMENT_TYPE_LABELS: Record<string, string> = {
  exclusive: 'בלעדי',
  non_exclusive: 'לא בלעדי',
  regular: 'רגיל',
};

export const PROPERTY_KIND_LABELS: Record<PropertyKind, string> = {
  apartment: 'מגורים (דירה)',
  house: 'מגורים (בית)',
  office: 'משרדים',
  commercial: 'מסחרי',
  industrial: 'תעשייה',
  land: 'מגרש',
  mixed_use: 'שימושים מעורבים',
  warehouse: 'מחסנים ולוגיסטיקה',
  other: 'אחר',
};

/** @deprecated use PROPERTY_KIND_LABELS after ENUM migration on prod */
export const PROPERTY_KIND_LABELS_PLANNED: Record<string, string> = {};

export const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  for_sale: 'למכירה',
  for_rent: 'להשכרה',
  sold: 'נמכר',
  rented: 'הושכר',
};

export const SIGNING_STATUS_LABELS: Record<SigningStatus, string> = {
  pending: 'ממתין',
  sent: 'נשלח',
  opened: 'נפתח',
  declined: 'נדחה',
  revoked: 'בוטל',
  signed: 'נחתם',
  expired: 'פג תוקף',
};

export const INVITE_STATUS_LABELS: Record<string, string> = {
  pending: 'ממתין',
  claimed: 'נקלט',
  cancelled: 'בוטל',
};

export type { UserRole };
