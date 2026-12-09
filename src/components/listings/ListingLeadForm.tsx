import { CheckCircle2, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { submitPublicListingLead } from '../../lib/services';
import { ServiceError } from '../../lib/services/serviceHelpers';

type Props = { listingId: string };

export function ListingLeadForm({ listingId }: Props) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError('');
    try {
      await submitPublicListingLead({ listingId, fullName, phone, email: email || undefined, message: message || undefined });
      setSent(true);
    } catch (err) {
      setError(err instanceof ServiceError ? err.message : 'לא ניתן לשלוח את הפנייה כעת.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-2xl border border-success/40 bg-success/10 p-5 text-center" role="status">
        <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-success" aria-hidden />
        <p className="font-semibold">הפנייה התקבלה</p>
        <p className="text-sm text-muted-foreground">המשווק יחזור אליכם בהקדם.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-5" aria-label="השארת פרטים">
      <h2 className="text-lg font-semibold">מעוניינים? השאירו פרטים</h2>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">שם מלא</span>
        <Input name="lead-name" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">טלפון</span>
        <Input name="lead-phone" required type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">אימייל (רשות)</span>
        <Input name="lead-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">הודעה (רשות)</span>
        <textarea
          name="lead-message"
          maxLength={2000}
          className="min-h-[72px] w-full rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={sending}>
        <Send className="h-4 w-4" />
        {sending ? 'שולח...' : 'שליחת פנייה'}
      </Button>
      <p className="text-[11px] text-muted-foreground">הפרטים יועברו למשווק המודעה בלבד.</p>
    </form>
  );
}
