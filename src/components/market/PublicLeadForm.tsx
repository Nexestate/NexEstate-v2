import { CheckCircle2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export type PublicLeadValues = { name: string; phone: string; email: string; message: string };

interface PublicLeadFormProps {
  onSubmit: (values: PublicLeadValues) => Promise<void>;
  requirePhone?: boolean;
  successMessage?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_name: 'יש להזין שם מלא (לפחות 2 תווים).',
  invalid_phone: 'מספר הטלפון אינו תקין.',
  invalid_email: 'כתובת האימייל אינה תקינה.',
  rate_limited: 'התקבלו פניות רבות בזמן קצר. נסו שוב בעוד מספר דקות.',
  listing_not_available: 'המודעה כבר אינה זמינה לפניות.',
  broker_not_public: 'הפרופיל אינו זמין לפניות כרגע.',
};

function messageFor(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const code = Object.keys(ERROR_MESSAGES).find((k) => raw.includes(k));
  return code ? ERROR_MESSAGES[code]! : 'שליחת הפנייה נכשלה. נסו שוב.';
}

export function PublicLeadForm({
  onSubmit,
  requirePhone = false,
  successMessage = 'הפנייה נשלחה. המתווך יחזור אליכם בהקדם.',
}: PublicLeadFormProps) {
  const id = useId();
  const [values, setValues] = useState<PublicLeadValues>({ name: '', phone: '', email: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const set = (key: keyof PublicLeadValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit({
        name: values.name.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        message: values.message.trim(),
      });
      setSent(true);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <p className="flex items-center gap-2 text-sm text-success" role="status">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
        {successMessage}
      </p>
    );
  }

  return (
    <form className="space-y-3" onSubmit={(e) => void submit(e)}>
      <Input id={`${id}-name`} label="שם מלא" required autoComplete="name" value={values.name} onChange={set('name')} />
      <Input
        id={`${id}-phone`}
        label="טלפון"
        type="tel"
        dir="ltr"
        inputMode="tel"
        autoComplete="tel"
        required={requirePhone}
        pattern="[0-9+\-\s]{9,20}"
        title="מספר טלפון בן 9 עד 15 ספרות"
        value={values.phone}
        onChange={set('phone')}
      />
      <Input
        id={`${id}-email`}
        label="אימייל"
        type="email"
        dir="ltr"
        autoComplete="email"
        value={values.email}
        onChange={set('email')}
      />
      <div className="space-y-1.5">
        <label htmlFor={`${id}-message`} className="text-sm font-medium text-foreground">
          הודעה
        </label>
        <textarea
          id={`${id}-message`}
          className="min-h-24 w-full rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          maxLength={2000}
          value={values.message}
          onChange={set('message')}
        />
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? 'שולח…' : 'שליחה'}
      </Button>
    </form>
  );
}
