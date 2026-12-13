import type { SigningLink } from '../types/domain';
import { isBrokerageDraftLink } from './services/brokerageAgreementDraftService';

export type SigningChipVariant = 'outline' | 'primary' | 'success' | 'warning' | 'destructive';

export type SigningPresentation = {
  lifecycleLabel: string;
  lifecycleVariant: SigningChipVariant;
  sendLabel: string | null;
  pdfLabel: string | null;
  isDraft: boolean;
  isSigned: boolean;
};

/** User-facing status chips — derived from DB fields only. */
export function presentSigningLink(link: SigningLink & { sent_at?: string | null }): SigningPresentation {
  if (isBrokerageDraftLink(link)) {
    return {
      lifecycleLabel: 'טיוטה',
      lifecycleVariant: 'outline',
      sendLabel: null,
      pdfLabel: 'טיוטה — ללא מסמך סופי',
      isDraft: true,
      isSigned: false,
    };
  }

  const now = Date.now();
  const expired = link.expires_at ? new Date(link.expires_at).getTime() < now : false;
  const signed = link.status === 'signed' || Boolean(link.signed_at);
  const emailedAt = link.sent_at ? new Date(String(link.sent_at)).getTime() : 0;

  let lifecycleLabel = 'מוכן לשליחה';
  let lifecycleVariant: SigningChipVariant = 'outline';
  if ((link.status as string) === 'cancelled') {
    lifecycleLabel = 'בוטל';
    lifecycleVariant = 'destructive';
  } else if (signed) {
    lifecycleLabel = 'נחתם';
    lifecycleVariant = 'success';
  } else if (expired || link.status === 'expired') {
    lifecycleLabel = 'פג תוקף';
    lifecycleVariant = 'warning';
  } else if (emailedAt > 0) {
    lifecycleLabel = 'נשלח במייל — ממתין לחתימה';
    lifecycleVariant = 'primary';
  } else if (link.status === 'sent') {
    lifecycleLabel = 'הועבר ללקוח (לא אומת מייל)';
    lifecycleVariant = 'warning';
  } else if (link.status === 'pending') {
    lifecycleLabel = 'מוכן לשליחה';
    lifecycleVariant = 'outline';
  } else {
    lifecycleLabel = 'ממתין לחתימה';
  }

  let sendLabel: string | null = null;
  if (emailedAt > 0) {
    sendLabel = `נשלח במייל · ${new Date(emailedAt).toLocaleString('he-IL')}`;
  } else if (link.status === 'sent') {
    sendLabel = 'סומן ידנית כהועבר — לא נשלח מייל מהמערכת';
  } else {
    sendLabel = 'טרם נשלח במייל';
  }

  let pdfLabel: string | null = null;
  if (signed) {
    pdfLabel = link.pdf_url ? 'PDF חתום — מוכן להורדה' : 'PDF בהפקה';
  } else {
    pdfLabel = 'הסכם טרם נחתם — PDF חתום יופק לאחר חתימה';
  }

  return {
    lifecycleLabel,
    lifecycleVariant,
    sendLabel,
    pdfLabel,
    isDraft: false,
    isSigned: signed,
  };
}