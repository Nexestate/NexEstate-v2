import { Check, Copy, FileDown, Mail, MessageCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AGREEMENT_TYPE_LABELS } from '../../lib/constants';
import { presentSigningLink } from '../../lib/signingLinkPresentation';
import type { SigningLink } from '../../types/domain';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

export type SigningCompletionContext = {
  linkId: string;
  token: string;
  clientEmail?: string;
  clientName: string;
  status: SigningLink['status'];
  sent_at?: string | null;
  agreement_type?: string;
  property_description?: string;
  document_title?: string;
  created_at?: string;
};

function maskSigningUrl(fullUrl: string): string {
  try {
    const u = new URL(fullUrl);
    const parts = u.pathname.split('/');
    const token = parts[parts.length - 1] ?? '';
    const masked = token.length > 6 ? `${token.slice(0, 3)}••••••` : '••••••';
    return `${u.host}/sign/${masked}`;
  } catch {
    return '…';
  }
}

type Props = {
  signingUrl: string;
  ctx: SigningCompletionContext;
  linkForPresentation?: SigningLink;
  copied: boolean;
  onCopy: () => void;
  emailError?: string | null;
  emailAdminDetail?: string | null;
  emailSending?: boolean;
  pdfLoading?: boolean;
  pdfUrl?: string | null;
  pdfError?: string | null;
  copySuccessLabel?: string;
  signedCopyError?: string | null;
  signedCopySending?: boolean;
  onSendEmail?: () => void;
  onPreviewPdf?: () => void;
  onViewSignedPdf?: () => void;
  onRecoverPdf?: () => void;
  onSendSignedCopy?: () => void;
  onWhatsApp?: () => void;
  onClose: () => void;
  showDemoHint?: boolean;
  onEditAgreement?: () => void;
};

export function SigningLinkCompletionView({
  signingUrl,
  ctx,
  linkForPresentation,
  copied,
  onCopy,
  emailError,
  emailAdminDetail,
  emailSending,
  pdfLoading,
  pdfUrl,
  pdfError,
  copySuccessLabel = 'הקישור הועתק',
  signedCopyError,
  signedCopySending,
  onSendEmail,
  onPreviewPdf,
  onViewSignedPdf,
  onRecoverPdf,
  onSendSignedCopy,
  onWhatsApp,
  onClose,
  showDemoHint,
  onEditAgreement,
}: Props) {
  const [showFullUrl, setShowFullUrl] = useState(false);
  const presentation = useMemo(() => {
    if (linkForPresentation) return presentSigningLink(linkForPresentation);
    const stub: SigningLink & { sent_at?: string | null } = {
      id: ctx.linkId,
      token: ctx.token,
      client_name: ctx.clientName,
      agreement_type: ctx.agreement_type ?? 'exclusive',
      status: ctx.status,
      sent_at: ctx.sent_at ?? undefined,
    };
    return presentSigningLink(stub);
  }, [ctx, linkForPresentation]);

  const title =
    ctx.document_title ||
    `הסכם — ${ctx.clientName}${ctx.property_description ? ` · ${ctx.property_description}` : ''}`;
  const typeLabel = AGREEMENT_TYPE_LABELS[ctx.agreement_type ?? 'exclusive'] ?? ctx.agreement_type;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold text-foreground">קישור החתימה מוכן</h3>
        <p className="text-sm text-muted-foreground">
          ההסכם נשמר ברשימה. ניתן לסגור ולחזור אליו בכל עת מ«הסכמי תיווך וחתימות».
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card/50 p-4 space-y-2">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">
          סוג: {typeLabel}
          {ctx.clientEmail ? ` · ${ctx.clientEmail}` : ''}
        </p>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={presentation.lifecycleVariant}>{presentation.lifecycleLabel}</Badge>
          </div>
          {presentation.inviteDeliveryLabel ? (
            <p className="text-xs text-muted-foreground">{presentation.inviteDeliveryLabel}</p>
          ) : null}
          {presentation.signedCopyDeliveryLabel ? (
            <p className="text-xs text-muted-foreground">עותק חתום: {presentation.signedCopyDeliveryLabel}</p>
          ) : null}
        </div>
        {ctx.created_at ? (
          <p className="text-xs text-muted-foreground">
            נוצר {new Date(ctx.created_at).toLocaleString('he-IL')}
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">קישור לחתימה</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch" dir="ltr">
          <div className="min-w-0 flex-1 overflow-hidden rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono">
            <span className="block truncate text-end" title={showFullUrl ? signingUrl : undefined}>
              {showFullUrl ? signingUrl : maskSigningUrl(signingUrl)}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10 shrink-0 sm:min-w-[5.5rem]"
            onClick={onCopy}
            aria-label={copied ? copySuccessLabel : 'העתק קישור'}
          >
            <Copy className="h-4 w-4 shrink-0" />
            <span className="truncate">{copied ? copySuccessLabel : 'העתק'}</span>
          </Button>
        </div>
        <button
          type="button"
          className="text-xs text-primary hover:underline"
          onClick={() => setShowFullUrl((v) => !v)}
        >
          {showFullUrl ? 'הסתר כתובת מלאה' : 'הצג כתובת מלאה'}
        </button>
      </div>

      {emailError ? <p className="text-sm text-destructive">{emailError}</p> : null}
      {emailAdminDetail ? (
        <p className="rounded-lg border border-border bg-muted/40 p-2 font-mono text-xs text-muted-foreground">
          פרטי ספק (מנהל): {emailAdminDetail}
        </p>
      ) : null}
      {pdfError ? <p className="text-sm text-destructive">{pdfError}</p> : null}
      {signedCopyError ? <p className="text-sm text-destructive">{signedCopyError}</p> : null}
      {showDemoHint ? (
        <p className="text-xs text-muted-foreground">
          שליחה אינה אוטומטית. העתקה או WhatsApp לא מסמנים מייל כנשלח.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2">
        {onSendEmail && ctx.clientEmail ? (
          <Button type="button" className="w-full" onClick={onSendEmail} disabled={emailSending}>
            <Mail className="h-4 w-4" />
            {emailSending ? 'שולח…' : 'שליחה במייל'}
          </Button>
        ) : null}
        {onWhatsApp ? (
          <Button type="button" variant="outline" className="w-full" onClick={onWhatsApp}>
            <MessageCircle className="h-4 w-4" />
            שיתוף ב-WhatsApp
          </Button>
        ) : null}
        {onPreviewPdf ? (
          <Button type="button" variant="outline" className="w-full" disabled={pdfLoading} onClick={onPreviewPdf}>
            <FileDown className="h-4 w-4" />
            {pdfLoading ? 'מפיק…' : presentation.isSigned ? 'צפייה בהסכם החתום' : 'תצוגה מקדימה'}
          </Button>
        ) : null}
        {onViewSignedPdf && !onPreviewPdf ? (
          <Button type="button" variant="outline" className="w-full" onClick={onViewSignedPdf}>
            <FileDown className="h-4 w-4" />
            צפייה בהסכם החתום
          </Button>
        ) : null}
        {onRecoverPdf ? (
          <Button type="button" variant="outline" disabled={pdfLoading} onClick={onRecoverPdf}>
            שחזור עותק PDF מהחתימה השמורה
          </Button>
        ) : null}
        {onSendSignedCopy ? (
          <Button type="button" variant="outline" className="w-full" disabled={signedCopySending} onClick={onSendSignedCopy}>
            <Mail className="h-4 w-4" />
            {signedCopySending ? 'שולח…' : 'שליחת העתק חתום'}
          </Button>
        ) : null}
        {onEditAgreement && ctx.status !== 'signed' ? (
          <Button type="button" variant="outline" className="w-full" onClick={onEditAgreement}>
            עריכת הסכם
          </Button>
        ) : null}
        {pdfUrl ? (
          <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="sm:col-span-2">
            <Button type="button" variant="outline" className="w-full">
              <FileDown className="h-4 w-4" />
              הורדת PDF
            </Button>
          </a>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:justify-between">
        <Link to="/broker/agreements" className="w-full sm:w-auto">
          <Button type="button" variant="outline" className="w-full" onClick={onClose}>
            חזרה להסכמים שלי
          </Button>
        </Link>
        <Button type="button" variant="ghost" className="w-full sm:w-auto" onClick={onClose}>
          סגור
        </Button>
      </div>

      <p className="flex items-center gap-2 text-xs text-success">
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
        הקישור נשמר — ניתן לפתוח שוב מרשימת ההסכמים
      </p>
    </div>
  );
}