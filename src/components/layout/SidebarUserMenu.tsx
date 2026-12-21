import { useEffect, useRef, useState } from 'react';
import { LogOut, MoreVertical, Pencil, RotateCcw } from 'lucide-react';
import { cn } from '../../lib/utils';

type Props = {
  editMode: boolean;
  onToggleEdit: () => void;
  onResetDefaults: () => void;
  onSignOut: () => void;
  className?: string;
};

export function SidebarUserMenu({ editMode, onToggleEdit, onResetDefaults, onSignOut, className }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const itemClass =
    'flex w-full items-center gap-2 rounded-md px-3 py-2 text-start text-sm text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none';

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="אפשרויות משתמש ותפריט"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreVertical className="h-4 w-4" aria-hidden />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute bottom-full end-0 z-50 mb-2 w-64 rounded-xl border border-border bg-card p-1 text-foreground shadow-lg"
        >
          {confirmReset ? (
            <div className="space-y-2 p-2" role="alertdialog" aria-label="שחזור תפריט ברירת מחדל">
              <p className="text-sm">לשחזר את תפריט ברירת המחדל? ההצמדות והסדר שקבעת יימחקו.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-md bg-destructive px-3 py-1.5 text-sm font-medium text-white"
                  onClick={() => {
                    onResetDefaults();
                    setOpen(false);
                  }}
                  autoFocus
                >
                  שחזור
                </button>
                <button
                  type="button"
                  className="rounded-md border border-border px-3 py-1.5 text-sm"
                  onClick={() => setConfirmReset(false)}
                >
                  ביטול
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  onToggleEdit();
                  setOpen(false);
                }}
              >
                <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden />
                {editMode ? 'סיום התאמה אישית' : 'התאמה אישית של התפריט'}
              </button>
              <button type="button" role="menuitem" className={itemClass} onClick={() => setConfirmReset(true)}>
                <RotateCcw className="h-4 w-4 text-muted-foreground" aria-hidden />
                שחזור תפריט ברירת מחדל
              </button>
              <div className="my-1 border-t border-border" />
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
              >
                <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
                התנתקות
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
