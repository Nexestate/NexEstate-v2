import { useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import {
  disconnectIntegration,
  saveIntegrationConnection,
  testIntegrationConnection,
} from '../../lib/services/integrationConnectionService';
import type { IntegrationConnectionPublic } from '../../lib/services/integrationConnectionService';

type Props = {
  connection?: IntegrationConnectionPublic;
  onChanged: () => void;
};

export function MorningIntegrationPanel({ connection, onChanged }: Props) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState<'test' | 'save' | 'disconnect' | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' | 'info' } | null>(null);

  const isConnected = connection?.status === 'connected';

  const runTest = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      setMessage({ text: 'לחיבור אמיתי ל-Sandbox יש למלא מזהה לקוח וסיסמת API מ-Morning.', tone: 'info' });
      return;
    }
    setBusy('test');
    setMessage(null);
    const result = await testIntegrationConnection({
      providerSlug: 'morning',
      credentials: { client_id: clientId.trim(), client_secret: clientSecret.trim() },
      environment: 'sandbox',
    });
    setBusy(null);
    const tone =
      result.code === 'SYNTHETIC_QA' ? 'info' : result.ok ? 'ok' : 'error';
    setMessage({
      text: result.ok
        ? result.detail ?? 'החיבור ל-Sandbox הצליח'
        : `${result.detail ?? 'הבדיקה נכשלה'}${result.code ? ` (${result.code})` : ''}`,
      tone,
    });
  };

  const runSave = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      setMessage({ text: 'יש למלא מזהה לקוח וסיסמת API לפני שמירה.', tone: 'info' });
      return;
    }
    setBusy('save');
    setMessage(null);
    const result = await saveIntegrationConnection({
      providerSlug: 'morning',
      credentials: { client_id: clientId.trim(), client_secret: clientSecret.trim() },
      environment: 'sandbox',
    });
    setBusy(null);
    if (!result.success) {
      setMessage({ text: result.error ?? 'השמירה נכשלה', tone: 'error' });
      return;
    }
    setClientSecret('');
    setMessage({
      text: 'החיבור נשמר בהצפנה בשרת. סטטוס «מחובר» מוצג רק לאחר בדיקה מוצלחת.',
      tone: 'ok',
    });
    onChanged();
  };

  const runDisconnect = async () => {
    setBusy('disconnect');
    setMessage(null);
    await disconnectIntegration('morning');
    setBusy(null);
    setClientId('');
    setClientSecret('');
    setMessage({ text: 'החיבור נותק.', tone: 'info' });
    onChanged();
  };

  const messageClass =
    message?.tone === 'error'
      ? 'text-destructive'
      : message?.tone === 'ok'
        ? 'text-success'
        : 'text-muted-foreground';

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-border bg-card/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">חיבור Morning (Sandbox)</span>
        <Badge variant={isConnected ? 'success' : 'outline'}>
          {isConnected ? 'מחובר' : 'לא מחובר'}
        </Badge>
      </div>
      {connection?.last_tested_at ? (
        <p className="text-xs text-muted-foreground">
          בדיקה אחרונה:{' '}
          {new Date(connection.last_tested_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}
        </p>
      ) : null}
      {connection?.last_error ? (
        <p className="text-xs text-destructive">{connection.last_error}</p>
      ) : null}

      <div className="space-y-2">
        <label className="text-meta block text-xs">מזהה לקוח (Client ID)</label>
        <Input
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          autoComplete="off"
          placeholder={isConnected ? 'הזינו מזהה חדש להחלפה' : 'מ-Morning / חשבונית ירוקה'}
          className="min-h-11"
        />
        <label className="text-meta block text-xs">סיסמת API</label>
        <Input
          type="password"
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          autoComplete="new-password"
          placeholder="לא נשמר בדפדפן לאחר שמירה"
          className="min-h-11"
        />
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" className="min-h-10" disabled={busy !== null} onClick={() => void runTest()}>
          {busy === 'test' ? 'בודק…' : 'בדיקה מול Sandbox'}
        </Button>
        <Button type="button" size="sm" className="min-h-10" disabled={busy !== null} onClick={() => void runSave()}>
          {busy === 'save' ? 'שומר…' : isConnected ? 'החלף מפתחות' : 'שמור חיבור'}
        </Button>
        {isConnected ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-10"
            disabled={busy !== null}
            onClick={() => void runDisconnect()}
          >
            {busy === 'disconnect' ? 'מנתק…' : 'נתק'}
          </Button>
        ) : null}
      </div>
      {message ? <p className={`text-xs ${messageClass}`}>{message.text}</p> : null}
    </div>
  );
}