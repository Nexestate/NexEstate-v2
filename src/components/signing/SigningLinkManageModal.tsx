import { useEffect, useMemo, useState } from 'react';
import type { SigningLink } from '../../types/domain';
import { Modal } from '../ui/Modal';
import { SigningLinkCompletionView, type SigningCompletionContext } from './SigningLinkCompletionView';
import { generateAgreementPdf, sendSignedCopyEmail } from '../../lib/services/edgeFunctions';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { isAdminRole } from '../../lib/edgeFunctionErrors';
import { useAuth } from '../../contexts/AuthContext';

type Props = {
  open: boolean;
  link: SigningLink | null;
  onClose: () => void;
  onSendEmail: (link: SigningLink) => Promise<{ sent: boolean; error?: string; providerDetail?: string }>;
  onEditAgreement?: (link: SigningLink) => void;
  onDeliveryUpdated?: () => void;
};

export function SigningLinkManageModal({
  open,
  link,
  onClose,
  onSendEmail,
  onEditAgreement,
  onDeliveryUpdated,
}: Props) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailAdminDetail, setEmailAdminDetail] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(link?.pdf_url ?? null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [signedCopySending, setSignedCopySending] = useState(false);
  const [signedCopyError, setSignedCopyError] = useState<string | null>(null);

  useEffect(() => {
    setPdfUrl(link?.pdf_url ?? null);
    setPdfError(null);
    setEmailError(null);
    setSignedCopyError(null);
  }, [link?.id, link?.pdf_url]);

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
      document_title: link.document_title,
      created_at: link.created_at,
    };
  }, [link]);

  if (!link || !ctx) return null;

  const copyUrl = () => {
    void navigator.clipboard.writeText(signingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const whatsappShare = () => {
    const phone = link.client_phone?.replace(/\D/g, '');
    const text = encodeURIComponent(
      `שלום ${link.client_name}, מצורף קישור לחתימה דיגיטלית: ${signingUrl}`,
    );
    const base = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(base, '_blank', 'noopener,noreferrer');
  };

  const openPdfUrl = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const runPreview = () => {
    const isSigned = link.status === 'signed' || Boolean(link.signed_at);
    if (isSigned) {
      if (link.pdf_url) {
        openPdfUrl(link.pdf_url);
        return;
      }
      setPdfLoading(true);
      setPdfError(null);
      void generateAgreementPdf(link.id, { preview: false, token: link.token }).then((result) => {
        setPdfLoading(false);
        if (result.url) {
          setPdfUrl(result.url);
          openPdfUrl(result.url);
        } else {
          setPdfError(result.error ?? 'תצוגה מקדימה אינה זמינה כרגע');
        }
      });
      return;
    }
    setPdfLoading(true);
    setPdfError(null);
    void generateAgreementPdf(link.id, { preview: true, token: link.token }).then((result) => {
      setPdfLoading(false);
      if (result.url) {
        setPdfUrl(result.url);
        openPdfUrl(result.url);
      } else {
        setPdfError(result.error ?? 'תצוגה מקדימה אינה זמינה כרגע');
      }
    });
  };

  const sendSignedCopy = () => {
    setSignedCopySending(true);
    setSignedCopyError(null);
    void sendSignedCopyEmail({ signingLinkId: link.id, recipients: 'both' }).then((result) => {
      setSignedCopySending(false);
      if (!result.ok) {
        setSignedCopyError(result.error ?? 'שליחת העתק חתום נכשלה');
      } else {
        onDeliveryUpdated?.();
      }
    });
  };

  const isSigned = link.status === 'signed' || Boolean(link.signed_at);

  return (
    <Modal open={open} onClose={onClose} title="ניהול הסכם לחתימה" size="lg">
      <SigningLinkCompletionView
        signingUrl={signingUrl}
        ctx={ctx}
        linkForPresentation={link}
        copied={copied}
        copySuccessLabel="הקישור הועתק"
        onCopy={copyUrl}
        emailError={emailError}
        emailAdminDetail={emailAdminDetail}
        emailSending={emailSending}
        pdfLoading={pdfLoading}
        pdfUrl={pdfUrl}
        pdfError={pdfError}
        signedCopyError={signedCopyError}
        signedCopySending={signedCopySending}
        showDemoHint={!isDemoMode()}
        onWhatsApp={link.client_phone ? whatsappShare : undefined}
        onSendEmail={
          link.client_email && !isSigned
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
        onPreviewPdf={!isDemoMode() ? runPreview : undefined}
        onViewSignedPdf={
          isSigned && pdfUrl ? () => openPdfUrl(pdfUrl) : isSigned ? runPreview : undefined
        }
        onSendSignedCopy={isSigned && !isDemoMode() ? sendSignedCopy : undefined}
        onEditAgreement={!isSigned && onEditAgreement ? () => onEditAgreement(link) : undefined}
        onClose={onClose}
      />
    </Modal>
  );
}