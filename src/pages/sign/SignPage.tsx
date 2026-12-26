import { CheckCircle, Download, FileSignature, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Logo } from '../../components/layout/Logo';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { SignaturePad } from '../../components/ui/SignaturePad';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import { labelDeliveryRecipient, readSignedCopyDelivery } from '../../lib/signedCopyDelivery';
import { completeSigning, fetchSigningLink } from '../../lib/services';
import type { SigningLink } from '../../types/domain';

export function SignPage() {
  const { token } = useParams<{ token: string }>();
  const [link, setLink] = useState<SigningLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signed, setSigned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(
    () => setPublicPageMeta({ title: 'חתימה דיגיטלית | NexEstate', canonicalPath: null, robots: 'noindex, nofollow' }),
    [],
  );

  useEffect(() => {
    if (!token) {
      setError('קישור לא תקין');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setSigned(false);
    setLink(null);
    setPdfUrl(null);
    setSignature(null);
    setError('');
    fetchSigningLink(token).then((data) => {
      if (cancelled) return;
      if (!data) {
        setError('קישור לא נמצא או שפג תוקפו');
      } else if (data.status === 'signed') {
        setLink(data);
        setSigned(true);
        if (data.pdf_url) setPdfUrl(data.pdf_url);
      } else if (!['pending', 'sent', 'opened'].includes(data.status)) {
        setError('קישור זה פג תוקף');
      } else {
        setLink(data);
        setName(data.client_name);
        setPhone(data.client_phone ?? '');
        setEmail(data.client_email ?? '');
      }
    }).catch(() => {
      if (!cancelled) setError('לא ניתן לבדוק את הקישור כרגע. נסו שוב.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [token]);

  const refreshPdf = async () => {
    if (!token) return;
    const data = await fetchSigningLink(token).catch(() => null);
    setPdfUrl(data?.pdf_url ?? null);
    if (data) setLink(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature) {
      setError('נדרשת חתימה');
      return;
    }
    if (!token) return;

    setSubmitting(true);
    setError('');
    const result = await completeSigning(token, {
      client_name: name,
      client_phone: phone,
      client_email: email || undefined,
      signature_data: signature,
    }).catch(() => ({ ok: false, link: null, pdfUrl: null }));
    setSubmitting(false);

    if (result.ok) {
      const refreshed = result.link ?? (await fetchSigningLink(token).catch(() => null));
      if (refreshed) setLink(refreshed);
      const pdf = result.pdfUrl ?? refreshed?.pdf_url ?? null;
      if (pdf) setPdfUrl(pdf);

      const clientDelivery = readSignedCopyDelivery(refreshed?.hidden_details)?.client;
      const clientState =
        refreshed?.signer_copy_delivery_status ?? clientDelivery?.status;
      if (!pdf) {
        setDeliveryNote('החתימה נשמרה. עותק ה-PDF טרם זמין.');
      } else if (email && clientState === 'sent_to_provider') {
        setDeliveryNote(
          'עותק ההסכם נמסר לספק המייל לעיבוד. זה אינו אישור שהמייל הגיע לתיבת הדואר.',
        );
      } else if (
        email &&
        (clientState === 'pending_send' || clientState === 'preparing' || !clientState)
      ) {
        setDeliveryNote('החתימה נשמרה. ניתן להוריד את העותק כאן. משלוח המייל טרם אושר.');
      } else if (!email) {
        setDeliveryNote('לא נמסרה כתובת מייל — ניתן להוריד את ההסכם החתום למטה.');
      } else if (clientState === 'no_email') {
        setDeliveryNote('לא נמצאה כתובת מייל תקינה למשלוח עותק חתום — השתמשו בהורדה.');
      } else if (clientState === 'failed') {
        setDeliveryNote(
          'החתימה נשמרה, אך שליחת העותק במייל נכשלה. ניתן להוריד את המסמך למטה ולנסות שוב מאוחר יותר.',
        );
      } else if (clientState) {
        const he = labelDeliveryRecipient(clientDelivery ?? { status: clientState as never });
        setDeliveryNote(`מצב משלוח עותק חתום: ${he ?? 'בטיפול'}.`);
      }

      setSigned(true);
    } else {
      setError('לא הצלחנו לשמור את החתימה. בדקו את החיבור ונסו שוב.');
    }
  };

  if (loading) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error && !link) {
    return (
      <div dir="rtl" lang="he" className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
        <Logo className="mb-8 justify-center" showBeta={false} />
        <FileSignature className="mb-4 h-12 w-12 text-destructive" aria-hidden />
        <h1 className="text-xl font-bold">{error}</h1>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">
          ייתכן שהקישור הועתק באופן חלקי, בוטל או שפג תוקפו. פנו למתווך ששלח לכם את הקישור כדי לקבל קישור חדש.
        </p>
        <Link to="/" className="mt-6 text-sm font-medium text-primary hover:underline">
          לדף הבית של NexEstate
        </Link>
      </div>
    );
  }

  if (signed && link) {
    const address =
      link.property_address || link.exact_address || link.property_description;
    return (
      <div dir="rtl" lang="he" className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-lg">
          <Logo className="mb-8 justify-center" showBeta={false} />
          <div className="text-center">
            <div className="mb-6 grid h-16 w-16 place-items-center rounded-full bg-success/10 mx-auto">
              <CheckCircle className="h-8 w-8 text-success" />
            </div>
            <h1 className="text-2xl font-bold">החתימה הושלמה בהצלחה!</h1>
            <p className="mt-2 text-muted-foreground">ההסכם נחתם ונשמר במערכת.</p>
            <p className="mt-1 text-sm text-muted-foreground">תודה {link.client_name}</p>
          </div>

          <Card className="mt-8 text-start">
            <CardHeader>
              <CardTitle className="text-base">פרטי ההסכם</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {link.document_title ? <p className="font-medium">{link.document_title}</p> : null}
              <p>
                <span className="text-muted-foreground">סטטוס: </span>
                נחתם
                {link.signed_at
                  ? ` · ${new Date(link.signed_at).toLocaleString('he-IL')}`
                  : ''}
              </p>
              {link.property_title ? <p className="font-medium">{link.property_title}</p> : null}
              {address ? (
                <p className="flex items-start gap-1 text-muted-foreground">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  {address}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="mt-6 space-y-3">
            <h2 className="text-center text-sm font-semibold">הורדת ההסכם החתום</h2>
            {(pdfUrl || link.pdf_url) ? (
              <a href={pdfUrl || link.pdf_url} target="_blank" rel="noreferrer" className="block">
                <Button type="button" className="w-full" size="lg">
                  <Download className="h-4 w-4" />
                  הורדת PDF
                </Button>
              </a>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                העותק עדיין אינו זמין. אפשר לבדוק שוב או לפנות למפרסם ההסכם.
              </p>
            )}
            <Button type="button" variant="outline" className="w-full" onClick={refreshPdf}>
              רענון קישור ההורדה
            </Button>
            {deliveryNote ? (
              <p className="text-center text-xs text-muted-foreground">{deliveryNote}</p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" lang="he" className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto max-w-lg">
        <Logo className="mb-6 justify-center" showBeta={false} />

        <Card>
          <CardHeader className="text-center">
            <div className="mb-2 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 mx-auto">
              <FileSignature className="h-6 w-6 text-primary" />
            </div>
            <CardTitle>הסכם תיווך</CardTitle>
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
              מסמך זה טרם נחתם — החתימה דיגיטלית תיצור הסכם מחייב
            </p>
            <p className="text-sm text-muted-foreground">
              {link?.agreement_type === 'exclusive' ? 'הסכם בלעדיות' : 'הסכם תיווך רגיל'}
              {link?.commission_percent && ` • עמלה ${link.commission_percent}%`}
            </p>
          </CardHeader>

          <CardContent>
            {link?.property_title && (
              <div className="mb-6 rounded-xl bg-muted/50 p-4">
                <p className="text-sm text-muted-foreground">נכס</p>
                <p className="font-medium">{link.property_title}</p>
                {link.property_address && (
                  <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    {link.property_address}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="שם מלא" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input label="טלפון" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              <Input label='דוא"ל' type="email" value={email} onChange={(e) => setEmail(e.target.value)} />

              <div className="rounded-xl border border-border bg-muted/20 px-3 py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <SignaturePad onChange={setSignature} />
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? 'שומר...' : 'חתום ושלח'}
              </Button>
            </form>

            <p className="mt-4 text-center text-xs text-muted-foreground">
              בחתימה על מסמך זה אני מאשר/ת את תנאי ההסכם
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
