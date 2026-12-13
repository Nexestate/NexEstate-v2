import { useMemo, useState } from 'react';
import type { SigningLink } from '../../types/domain';
import { Modal } from '../ui/Modal';
import { SigningLinkCompletionView, type SigningCompletionContext } from './SigningLinkCompletionView';
import { generateAgreementPdf } from '../../lib/services/edgeFunctions';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { isAdminRole } from '../../lib/edgeFunctionErrors';
import { useAuth } from '../../contexts/AuthContext';

type Props = {
  open: boolean;
  link: SigningLink | null;
  onClose: () => void;
  onSendEmail: (link: SigningLink) => Promise<{ sent: boolean; error?: string; providerDetail?: string }>;
  onEditAgreement?: (link: SigningLink) => void;
};

export function SigningLinkManageModal({ open, link, onClose, onSendEmail, onEditAgreement }: Props) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailAdminDetail, setEmailAdminDetail] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(link?.pdf_url ?? null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const signingUrl = link ? `${window.location.origin}/sign/${link.token}` : '';
  const ctx: SigningCompletionContext | null = useMemo(() => {
    if (!link) return null;
    return {
      linkId: link.id,
      token: link.token,
      clientEmail: link.client_email,
      clientName: link.client_name,
      status: link.status,
      sent_at: link.sent_at,
      agreement_type: link.agreement_type,
      property_description: link.property_description,
      created_at: link.created_at,
    };
  }, [link]);

  if (!link || !ctx) return null;

  const copyUrl = () => {
    void navigator.clipboard.writeText(signingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappShare = () => {
    const phone = link.client_phone?.replace(/\D/g, '');
  const text = encodeURIComponent(
      `שלום ${link.client_name}, מצורף קישור לחתימה דיגיטלית: ${signingUrl}`,
    );
    const base = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(base, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal open={open} onClose={onClose} title="ניהול הסכם לחתימה" size="lg">
      <SigningLinkCompletionView
        signingUrl={signingUrl}
        ctx={ctx}
        linkForPresentation={link}
        copied={copied}
        onCopy={copyUrl}
        emailError={emailError}
        emailAdminDetail={emailAdminDetail}
        emailSending={emailSending}
        pdfLoading={pdfLoading}
        pdfUrl={pdfUrl}
        pdfError={pdfError}
        showDemoHint={!isDemoMode()}
        onWhatsApp={link.client_phone ? whatsappShare : undefined}
        onSendEmail={
          link.client_email && link.status !== 'signed'
            ? () => {
                setEmailSending(true);
                setEmailError(null);
                void onSendEmail(link).then((result) => {
                  setEmailSending(false);
                  if (!result.sent) {
                    setEmailError(result.error ?? 'שליחת המייל נכשלה');
                    if (isAdminRole(user?.role) && result.providerDetail) {
                      setEmailAdminDetail(result.providerDetail);
                    }
                  }
                });
              }
            : undefined
        }
        onPreviewPdf={
          !isDemoMode()
            ? () => {
                if (link.status === 'signed' && link.pdf_url) {
                  setPdfUrl(link.pdf_url);
                  return;
                }
                if (link.status === 'signed') return;
                setPdfLoading(true);
                setPdfError(null);
                void generateAgreementPdf(link.id, { preview: true }).then((url) => {
                  setPdfLoading(false);
                  if (url) setPdfUrl(url);
                  else setPdfError('תצוגה מקדימה אינה זמינה כרגע');
                });
              }
            : undefined
        }
        onEditAgreement={
          link.status !== 'signed' && onEditAgreement ? () => onEditAgreement(link) : undefined
        }
        onClose={onClose}
      />
    </Modal>
  );
}