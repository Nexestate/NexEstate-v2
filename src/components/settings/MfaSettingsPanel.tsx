import { useCallback, useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { CardTitle } from '../ui/Card';
import { Input } from '../ui/Input';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { supabase } from '../../lib/supabase';

type FactorRow = { id: string; status: string; friendly_name?: string };

export function MfaSettingsPanel() {
  const [factors, setFactors] = useState<FactorRow[]>([]);
  const [qr, setQr] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (isDemoMode() || !supabase) {
      setFactors([]);
      return;
    }
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      setMessage('לא ניתן לטעון את מצב האימות הדו־שלבי כרגע.');
      return;
    }
    const totp = (data?.totp ?? []) as FactorRow[];
    setFactors(totp);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function startEnroll() {
    if (!supabase || isDemoMode()) {
      setMessage('הרשמת אימות דו־שלבי זמינה בחשבון מחובר בלבד.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'NexEstate',
      });
      if (error || !data) {
        setMessage(
          'ההרשמה לא הושלמה. אם האימות הדו־שלבי עדיין לא הופעל בפרויקט, נדרש אישור נפרד להגדרות השרת.',
        );
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setMessage('סרקו את הקוד באפליקציית האימות והזינו את הקוד בן 6 הספרות.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnroll() {
    if (!supabase || !factorId || code.trim().length < 6) return;
    setBusy(true);
    setMessage(null);
    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error || !challenge.data) {
        setMessage('לא ניתן לאמת את הקוד כרגע. נסו שוב.');
        return;
      }
      const verified = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: code.trim(),
      });
      if (verified.error) {
        setMessage('הקוד שגוי או שפג תוקפו. נסו שוב.');
        return;
      }
      setQr(null);
      setFactorId(null);
      setCode('');
      setMessage('האימות הדו־שלבי הופעל לחשבון זה.');
      await reload();
    } finally {
      setBusy(false);
    }
  }

  async function disableFactor(id: string) {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
      setMessage(error ? 'לא ניתן לבטל את האימות הדו־שלבי כרגע.' : 'האימות הדו־שלבי בוטל.');
      await reload();
    } finally {
      setBusy(false);
    }
  }

  const verified = factors.filter((f) => f.status === 'verified');

  return (
    <div className="space-y-3 rounded-xl border border-border p-4">
      <CardTitle className="text-base">אימות דו־שלבי</CardTitle>
      <p className="text-sm text-muted-foreground">
        אפליקציית אימות לחשבון זה. אין אכיפה אוטומטית על מנהלים עד אישור נפרד.
      </p>
      {verified.length > 0 ? (
        <ul className="space-y-2 text-sm">
          {verified.map((factor) => (
            <li key={factor.id} className="flex items-center justify-between gap-2">
              <span>{factor.friendly_name || 'אפליקציית אימות'} פעיל</span>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void disableFactor(factor.id)}>
                ביטול
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void startEnroll()}>
          הרשמת אימות דו־שלבי
        </Button>
      )}
      {qr ? (
        <div className="space-y-2">
          <img src={qr} alt="קוד QR להרשמת אימות דו־שלבי" className="h-40 w-40 rounded-lg border border-border bg-white p-2" />
          <Input label="קוד אימות" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="button" disabled={busy} onClick={() => void verifyEnroll()}>
            אימות והפעלה
          </Button>
        </div>
      ) : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
