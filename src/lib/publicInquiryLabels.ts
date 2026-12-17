import type { PublicInquiryType } from './services/publicSiteInquiryService';

const INQUIRY_TYPE_HE: Record<PublicInquiryType, string> = {
  general: 'פנייה כללית',
  broker: 'פניית מתווך',
  agency: 'פניית סוכנות',
  property_management: 'ניהול נכסים',
  demo: 'בקשת הדגמה',
  partnership: 'שיתוף פעולה',
};

/** Human labels for provider handoff statuses — never imply mailbox delivery. */
export function emailStatusLabel(status: string | null | undefined): string {
  if (status == null || status === '') return 'טרם נשלח';
  switch (status) {
    case 'pending':
      return 'ממתין לשליחה';
    case 'sending':
      return 'שולח...';
    case 'sent_to_provider':
    case 'duplicate_suppressed':
      return 'הועבר לשליחה';
    case 'failed':
      return 'השליחה נכשלה';
    case 'skipped_no_provider':
      return 'דולג — ספק מייל לא זמין';
    case 'skipped_no_recipient':
      return 'דולג — אין נמען';
    default:
      return 'סטטוס לא ידוע';
  }
}

export function inquiryTypeLabel(type: string): string {
  return INQUIRY_TYPE_HE[type as PublicInquiryType] ?? type;
}

export type RetryOutcomeCode =
  | 'both_channels_sent'
  | 'partial_sent'
  | 'all_failed'
  | 'no_eligible_channels'
  | 'already_complete'
  | 'in_progress'
  | 'recovered_prior_provider'
  | 'delivery_uncertain';

export const DELIVERY_UNCERTAIN_MESSAGE =
  'לא ניתן לאמת את מצב השליחה הקודמת. נדרשת בדיקה לפני שליחה נוספת.';

export function retryOutcomeMessage(
  outcome: string | null | undefined,
  channels?: {
    visitor?: { status?: string | null; attemptedSend?: boolean; recovered?: boolean };
    admin?: { status?: string | null; attemptedSend?: boolean; recovered?: boolean };
  },
): { tone: 'success' | 'warning' | 'error' | 'info'; text: string } {
  const visitorBit =
    channels?.visitor?.attemptedSend || channels?.visitor?.recovered
      ? `אישור לפונה: ${emailStatusLabel(channels.visitor?.status)}`
      : null;
  const adminBit =
    channels?.admin?.attemptedSend || channels?.admin?.recovered
      ? `התראת מנהל: ${emailStatusLabel(channels.admin?.status)}`
      : null;
  const detail = [visitorBit, adminBit].filter(Boolean).join(' · ');

  switch (outcome) {
    case 'both_channels_sent':
      return {
        tone: 'success',
        text: detail ? `המייל הועבר לשליחה בהצלחה. ${detail}` : 'המייל הועבר לשליחה בהצלחה.',
      };
    case 'partial_sent':
      return {
        tone: 'warning',
        text: detail ? `חלק מההודעות הועברו לשליחה. ${detail}` : 'חלק מההודעות הועברו לשליחה.',
      };
    case 'recovered_prior_provider':
      return {
        tone: 'success',
        text: detail
          ? `עודכן סטטוס לפי שליחה קיימת אצל הספק. ${detail}`
          : 'עודכן סטטוס לפי שליחה קיימת אצל הספק.',
      };
    case 'already_complete':
      return { tone: 'info', text: 'לא נדרשת שליחה חוזרת — המיילים כבר הועברו לשליחה.' };
    case 'no_eligible_channels':
      return { tone: 'info', text: 'לא נדרשת שליחה חוזרת.' };
    case 'in_progress':
      return { tone: 'info', text: 'מתבצעת כעת שליחה עבור פנייה זו.' };
    case 'delivery_uncertain':
      return { tone: 'warning', text: DELIVERY_UNCERTAIN_MESSAGE };
    case 'all_failed':
      return { tone: 'error', text: 'לא הצלחנו לשלוח את המייל. ניתן לנסות שוב.' };
    default:
      return { tone: 'info', text: 'הפעולה הושלמה.' };
  }
}

export function shouldShowEmailRetry(
  visitor: string | null | undefined,
  admin: string | null | undefined,
): boolean {
  const retryable = (s: string | null | undefined) =>
    s == null ||
    s === '' ||
    s === 'pending' ||
    s === 'failed' ||
    s === 'skipped_no_provider' ||
    s === 'skipped_no_recipient' ||
    s === 'sending';

  if (visitor === 'sent_to_provider' && admin === 'sent_to_provider') return false;
  return retryable(visitor) || retryable(admin);
}
