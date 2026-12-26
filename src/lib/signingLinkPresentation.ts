import type { SigningLink } from '../types/domain';
import { readSignedCopyDelivery, summarizeSignedCopyDelivery } from './signedCopyDelivery';
import { isBrokerageDraftLink } from './services/brokerageAgreementDraftService';

export type SigningChipVariant = 'outline' | 'primary' | 'success' | 'warning' | 'destructive';

export type SigningPresentation = {
  lifecycleLabel: string;
  lifecycleVariant: SigningChipVariant;
  /** @deprecated use inviteDeliveryLabel */
  sendLabel: string | null;
  inviteDeliveryLabel: string | null;
  signedCopyDeliveryLabel: string | null;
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
      inviteDeliveryLabel: null,
      signedCopyDeliveryLabel: null,
      pdfLabel: 'טיוטה — ללא מסמך סופי',
      isDraft: true,
      isSigned: false,
    };
  }

  const now = Date.now();
  const expired = link.expires_at ? new Date(link.expires_at).getTime() <= now : false;
  const signed = link.status === 'signed' || Boolean(link.signed_at);
  const emailedAt = link.sent_at ? new Date(String(link.sent_at)).getTime() : 0;

  let lifecycleLabel = 'מוכן לשליחה';
  let lifecycleVariant: SigningChipVariant = 'outline';
  if (link.status === 'revoked' || link.status === 'declined') {
    lifecycleLabel = link.status === 'revoked' ? 'בוטל' : 'נדחה';
    lifecycleVariant = 'destructive';
  } else if (signed) {
    lifecycleLabel = 'נחתם';
    lifecycleVariant = 'success';
  } else if (expired || link.status === 'expired') {
    lifecycleLabel = 'פג תוקף';
    lifecycleVariant = 'warning';
  } else if (link.status === 'opened') {
    lifecycleLabel = 'נפתח — ממתין לחתימה';
    lifecycleVariant = 'primary';
  } else if (emailedAt > 0) {
    lifecycleLabel = 'ממתין לחתימה';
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

  let inviteDeliveryLabel: string | null = null;
  if (signed) {
    if (emailedAt > 0) {
      inviteDeliveryLabel = `הזמנה נמסרה לספק המייל · ${new Date(emailedAt).toLocaleString('he-IL')}`;
    } else if (link.status === 'sent') {
      inviteDeliveryLabel = 'קישור הועבר ידנית — לא אומת מייל מהמערכת';
    } else {
      inviteDeliveryLabel = 'טרם נשלח קישור לחתימה במייל';
    }
  } else if (emailedAt > 0) {
    inviteDeliveryLabel = `נמסר לספק המייל (הזמנה) · ${new Date(emailedAt).toLocaleString('he-IL')}`;
  } else if (link.status === 'sent') {
    inviteDeliveryLabel = 'קישור הועתק / שותף — לא אומת מייל מהמערכת';
  } else {
    inviteDeliveryLabel = 'טרם נשלח קישור לחתימה';
  }

  let signedCopyDeliveryLabel: string | null = null;
  if (signed) {
    const meta = readSignedCopyDelivery(link.hidden_details);
    signedCopyDeliveryLabel = summarizeSignedCopyDelivery(meta) ?? 'עותק חתום טרם נשלח';
    if (!meta && !link.pdf_url) {
      signedCopyDeliveryLabel = 'בהכנת המסמך';
    } else if (!meta && link.pdf_url) {
      signedCopyDeliveryLabel = 'עותק חתום טרם נשלח במייל';
    }
  }

  let pdfLabel: string | null = null;
  if (signed) {
    pdfLabel = link.pdf_url ? 'PDF חתום — מוכן להורדה' : 'בדיקת זמינות PDF בניהול ההסכם';
  } else {
    pdfLabel = 'הסכם טרם נחתם — PDF חתום יופק לאחר חתימה';
  }

  return {
    lifecycleLabel,
    lifecycleVariant,
    sendLabel: signed ? signedCopyDeliveryLabel : inviteDeliveryLabel,
    inviteDeliveryLabel,
    signedCopyDeliveryLabel,
    pdfLabel,
    isDraft: false,
    isSigned: signed,
  };
}