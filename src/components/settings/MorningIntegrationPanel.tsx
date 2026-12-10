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

const STATUS_LABEL: Record<string, string> = {
  connected: 'מחובר',
  disconnected: 'מנותק',
  error: 'שגיאה',
};

export function MorningIntegrationPanel({ connection, onChanged }: Props) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState<'test' | 'save' | 'disconnect' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const status = connection?.status ?? 'disconnected';
  const isConnected = status === 'connected';

  const runTest = async () => {
    setBusy('test');
    setMessage(null);
    const result = await testIntegrationConnection({
      providerSlug: 'morning',
      credentials:
        clientId && clientSecret
          ? { client_id: clientId, client_secret: clientSecret }
          : { client_id: 'synthetic-test', client_secret: 'synthetic-test' },
      environment: 'sandbox',
    });
    setBusy(null);
    setMessage(
      result.ok
        ? result.detail ?? 'החיבור הצליח'
        : `${result.detail ?? 'הבדיקה נכשלה'}${result.code ? ` (${result.code})` : ''}`,
    );
  };

  const runSave = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      setMessage('יש למלא מזהה לקוח וסיסמת API לפני שמירה.');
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
      setMessage(result.error ?? 'השמירה נכשלה');
      return;
    }
    setClientSecret('');
    setMessage('החיבור נשמר בהצפנה בשרת. המפתחות לא נשמרים בדפדפן.');
    onChanged();
  };

  const runDisconnect = async () => {
    setBusy('disconnect');
    setMessage(null);
    await disconnectIntegration('morning');
    setBusy(null);
    setClientId('');
    setClientSecret('');
    setMessage('החיבור נותק.');
    onChanged();
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-border bg-card/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">חיבור Morning (Sandbox)</span>
        <Badge variant={isConnected ? 'success' : 'outline'}>{STATUS_LABEL[status] ?? status}</Badge>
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
        />
        <label className="text-meta block text-xs">סיסמת API</label>
        <Input
          type="password"
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          autoComplete="new-password"
          placeholder="לא נשמר בדפדפן לאחר שמירה"
        />
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void runTest()}>
          {busy === 'test' ? 'בודק…' : 'בדיקת חיבור'}
        </Button>
        <Button type="button" size="sm" disabled={busy !== null} onClick={() => void runSave()}>
          {busy === 'save' ? 'שומר…' : isConnected ? 'החלף מפתחות' : 'שמור חיבור'}
        </Button>
        {isConnected ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy !== null}
            onClick={() => void runDisconnect()}
          >
            {busy === 'disconnect' ? 'מנתק…' : 'נתק'}
          </Button>
        ) : null}
      </div>
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}