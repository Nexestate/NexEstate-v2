import { useState } from 'react';
import { Button } from '../ui/Button';

interface DisconnectIntegrationButtonProps {
  providerName: string;
  busy: boolean;
  disabled?: boolean;
  onConfirm: () => void;
}

export function DisconnectIntegrationButton({ providerName, busy, disabled, onConfirm }: DisconnectIntegrationButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button type="button" size="sm" variant="ghost" className="min-h-10 text-destructive" disabled={disabled} onClick={() => setConfirming(true)}>
        {busy ? 'מנתק…' : 'ניתוק'}
      </Button>
    );
  }

  return (
    <div role="alertdialog" aria-label={`ניתוק ${providerName}`} className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
      <span className="flex-1">לנתק את {providerName}? פרטי ההתחברות השמורים יימחקו.</span>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={disabled}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
      >
        כן, לנתק
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        ביטול
      </Button>
    </div>
  );
}
