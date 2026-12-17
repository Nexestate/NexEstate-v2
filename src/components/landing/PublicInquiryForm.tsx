import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { submitPublicSiteInquiry, type PublicInquiryType } from '../../lib/services/publicSiteInquiryService';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

const TYPE_LABELS: Record<PublicInquiryType, string> = {
  general: 'פנייה כללית',
  broker: 'מתווך / סוכן',
  agency: 'משרד תיווך',
  property_management: 'ניהול נכסים',
  demo: 'בקשת הדגמה',
  partnership: 'שותפות עסקית',
};

type PublicInquiryFormProps = {
  inquiryType: PublicInquiryType;
  sourcePath: string;
  defaultSubject?: string;
  compact?: boolean;
};

function successCopy(visitorEmailStatus: string | null | undefined, notifyAttempted: boolean): {
  title: string;
  body: string;
} {
  if (visitorEmailStatus === 'sent_to_provider') {
    return {
      title: 'הפנייה התקבלה',
      body: 'שמרנו את הפרטים ושלחנו אישור לכתובת המייל שסיפקתם (מסירה לתיבת הדואר תלויה בספק המייל). צוות NexEstate יחזור אליכם לאחר בדיקה.',
    };
  }
  if (!notifyAttempted) {
    return {
      title: 'הפנייה התקבלה',
      body: 'שמרנו את הפרטים. צוות NexEstate יחזור אליכם לאחר בדיקה.',
    };
  }
  return {
    title: 'הפנייה נשמרה בהצלחה',
    body: 'הפרטים התקבלו אצל צוות NexEstate. אם לא קיבלתם אישור במייל, אין צורך לשלוח שוב — נחזור אליכם לאחר בדיקה.',
  };
}

export function PublicInquiryForm({
  inquiryType,
  sourcePath,
  defaultSubject = '',
  compact = false,
}: PublicInquiryFormProps) {
  const trapId = useId();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState(defaultSubject || TYPE_LABELS[inquiryType]);
  const [message, setMessage] = useState('');
  const [trap, setTrap] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    if (defaultSubject) setSubject(defaultSubject);
    else setSubject(TYPE_LABELS[inquiryType]);
  }, [defaultSubject, inquiryType]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = fullName.trim();
    const mail = email.trim();
    const subj = subject.trim();
    if (!name || !mail || !subj) {
      setError('נא למלא שם, דוא״ל ונושא.');
      return;
    }
    setLoading(true);
    setError('');
    setSuccess(null);
    try {
      const result = await submitPublicSiteInquiry({
        inquiryType,
        fullName: name,
        email: mail,
        phone: phone || undefined,
        subject: subj,
        message: message || undefined,
        sourcePath,
        websiteTrap: trap,
      });
      setSuccess(successCopy(result.visitorEmailStatus, result.notifyAttempted));
      setMessage('');
    } catch (err) {
      setError(err instanceof ServiceError ? err.message : 'לא הצלחנו לשלוח את הפנייה');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div role="status" className="rounded-2xl border border-success/30 bg-success/10 p-6 text-center">
        <p className="font-semibold text-success">{success.title}</p>
        <p className="mt-2 text-sm text-muted-foreground">{success.body}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="relative space-y-4" noValidate>
      <p className="text-xs text-muted-foreground">
        הפרטים נשמרים לצוות NexEstate בלבד ולא נחשפים למתווכים אחרים.{' '}
        <Link to="/privacy" className="text-primary underline">
          מדיניות פרטיות
        </Link>
      </p>
      <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>
        <Input label="שם מלא" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
        <Input label="דוא״ל" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <Input label="טלפון (אופציונלי)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        <Input label="נושא" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-muted-foreground">הודעה (אופציונלי)</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={compact ? 3 : 4}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
      </label>
      <div className="absolute -left-[9999px] opacity-0" aria-hidden>
        <label htmlFor={trapId}>Website</label>
        <input id={trapId} tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
      </div>
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      <Button type="submit" disabled={loading} className="w-full rounded-full sm:w-auto">
        {loading ? 'שולח…' : 'שליחת פנייה'}
      </Button>
    </form>
  );
}
