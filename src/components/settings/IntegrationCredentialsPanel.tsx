import { useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import {
  disconnectIntegration,
  saveIntegrationConnection,
  testIntegrationConnection,
  type IntegrationConnectionPublic,
} from '../../lib/services/integrationConnectionService';

export type CredentialField = { key: string; label: string; secret?: boolean };

type Props = {
  providerSlug: string;
  title: string;
  fields: CredentialField[];
  connection?: IntegrationConnectionPublic;
  onChanged: () => void;
};

export function IntegrationCredentialsPanel({ providerSlug, title, fields, connection, onChanged }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, ''])),
  );
  const [busy, setBusy] = useState<'test' | 'save' | 'disconnect' | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' | 'info' } | null>(null);

  const isConnected = connection?.status === 'connected';

  const credentials = () =>
    Object.fromEntries(fields.map((f) => [f.key, values[f.key]?.trim() ?? '']).filter(([, v]) => v));

  const runTest = async () => {
    const creds = credentials();
    if (fields.some((f) => !creds[f.key])) {
      setMessage({ text: 'יש למלא את כל השדות לפני בדיקה.', tone: 'info' });
      return;
    }
    setBusy('test');
    setMessage(null);
    const result = await testIntegrationConnection({
      providerSlug,
      credentials: creds,
      environment: 'sandbox',
    });
    setBusy(null);
    const tone = result.code === 'SYNTHETIC_QA' ? 'info' : result.ok ? 'ok' : 'error';
    setMessage({
      text: result.ok
        ? result.detail ?? 'הבדיקה הצליחה'
        : `${result.detail ?? 'הבדיקה נכשלה'}${result.code ? ` (${result.code})` : ''}`,
      tone,
    });
  };

  const runSave = async () => {
    const creds = credentials();
    if (fields.some((f) => !creds[f.key])) {
      setMessage({ text: 'יש למלא את כל השדות לפני שמירה.', tone: 'info' });
      return;
    }
    setBusy('save');
    setMessage(null);
    const result = await saveIntegrationConnection({
      providerSlug,
      credentials: creds,
      environment: 'sandbox',
    });
    setBusy(null);
    if (!result.success) {
      setMessage({ text: result.error ?? 'השמירה נכשלה', tone: 'error' });
      return;
    }
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.secret ? '' : values[f.key] ?? ''])));
    setMessage({
      text: 'החיבור נשמר בהצפנה. סטטוס «מחובר» מוצג רק לאחר בדיקה מוצלחת מול הספק.',
      tone: 'ok',
    });
    onChanged();
  };

  const runDisconnect = async () => {
    setBusy('disconnect');
    await disconnectIntegration(providerSlug);
    setBusy(null);
    setValues(Object.fromEntries(fields.map((f) => [f.key, ''])));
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
        <span className="text-sm font-medium">{title}</span>
        <Badge variant={isConnected ? 'success' : 'outline'}>{isConnected ? 'מחובר' : 'לא מחובר'}</Badge>
      </div>
      {fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">{f.label}</label>
          <Input
            type={f.secret ? 'password' : 'text'}
            value={values[f.key] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            autoComplete="off"
          />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy !== null} onClick={() => void runTest()}>
          {busy === 'test' ? 'בודק…' : 'בדיקת Sandbox'}
        </Button>
        <Button type="button" size="sm" disabled={busy !== null} onClick={() => void runSave()}>
          {busy === 'save' ? 'שומר…' : 'שמירה מוצפנת'}
        </Button>
        {isConnected ? (
          <Button type="button" size="sm" variant="destructive" disabled={busy !== null} onClick={() => void runDisconnect()}>
            ניתוק
          </Button>
        ) : null}
      </div>
      {message ? <p className={`text-xs ${messageClass}`}>{message.text}</p> : null}
    </div>
  );
}