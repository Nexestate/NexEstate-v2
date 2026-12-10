import type { Client } from '../../types/domain';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { CLIENT_TYPE_LABELS } from '../../types/domain';

type Props = {
  open: boolean;
  leadName: string;
  matches: Client[];
  busy?: boolean;
  onClose: () => void;
  onLinkExisting: (clientId: string) => void;
  onCreateNew: () => void;
};

export function ConvertLeadChoiceModal({
  open,
  leadName,
  matches,
  busy,
  onClose,
  onLinkExisting,
  onCreateNew,
}: Props) {
  return (
    <Modal open={open} onClose={onClose} title="המרת ליד ללקוח" size="md">
      <p className="text-sm text-muted-foreground">
        נמצאו לקוחות עם אותו מספר טלפון כמו בליד <span className="font-medium text-foreground">{leadName}</span>.
        בחרו לקוח קיים או צרו כרטיס חדש — לא נבצע מיזוג אוטומטי.
      </p>
      <ul className="mt-4 max-h-48 space-y-2 overflow-y-auto">
        {matches.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={busy}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-3 text-start transition-colors hover:bg-muted/50 disabled:opacity-60"
              onClick={() => onLinkExisting(c.id)}
            >
              <span>
                <span className="block font-medium">{c.full_name}</span>
                <span className="text-meta text-xs">{CLIENT_TYPE_LABELS[c.type]}</span>
              </span>
              <span className="text-xs text-primary">קשר לליד</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onCreateNew}>
          צור לקוח חדש
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          ביטול
        </Button>
      </div>
    </Modal>
  );
}