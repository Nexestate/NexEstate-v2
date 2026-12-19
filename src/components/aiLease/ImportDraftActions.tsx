import { MoreVertical } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';

type Props = {
  item: AiLeaseQueueItem;
  onResume: () => void;
  onRescan: () => void;
  onRetrySave?: () => void;
  onViewText?: () => void;
  onReattach: () => void;
  onDelete: () => void;
};

export function ImportDraftActions({
  item,
  onResume,
  onRescan,
  onRetrySave,
  onViewText,
  onReattach,
  onDelete,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" onClick={onResume}>
        המשך טיפול
      </Button>
      <div className="relative" ref={rootRef}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="פעולות נוספות לטיוטה"
          onClick={() => setOpen((v) => !v)}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
        {open ? (
          <ul
            role="menu"
            className="absolute end-0 top-full z-20 mt-1 min-w-[11rem] rounded-xl border border-border bg-card py-1 text-sm shadow-lg"
          >
            <li role="none">
              <button type="button" role="menuitem" className="w-full px-3 py-2 text-start hover:bg-muted" onClick={() => { setOpen(false); onRescan(); }}>
                סריקה מחדש
              </button>
            </li>
            <li role="none">
              <button type="button" role="menuitem" className="w-full px-3 py-2 text-start hover:bg-muted" onClick={() => { setOpen(false); onReattach(); }}>
                העלאה מחדש של הקובץ
              </button>
            </li>
            {item.storageStatus === 'failed' && onRetrySave ? (
              <li role="none">
                <button type="button" role="menuitem" className="w-full px-3 py-2 text-start hover:bg-muted" onClick={() => { setOpen(false); onRetrySave(); }}>
                  ניסיון שמירה
                </button>
              </li>
            ) : null}
            {item.documentText && onViewText ? (
              <li role="none">
                <button type="button" role="menuitem" className="w-full px-3 py-2 text-start hover:bg-muted" onClick={() => { setOpen(false); onViewText(); }}>
                  צפייה בטקסט
                </button>
              </li>
            ) : null}
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="w-full px-3 py-2 text-start text-destructive hover:bg-destructive/10"
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                מחיקת טיוטה
              </button>
            </li>
          </ul>
        ) : null}
      </div>
    </div>
  );
}