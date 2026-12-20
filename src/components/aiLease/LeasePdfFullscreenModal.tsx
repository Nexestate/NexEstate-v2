import { Maximize2, Minus, Plus, X } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/Button';
import { LeasePdfViewer } from './LeasePdfViewer';
import { cn } from '../../lib/utils';

type Props = {
  open: boolean;
  onClose: () => void;
  file: File | null;
  page: number;
  pageCount: number;
  fallbackText?: string | null;
  onPageChange: (page: number) => void;
};

export function LeasePdfFullscreenModal({
  open,
  onClose,
  file,
  page,
  pageCount,
  fallbackText,
  onPageChange,
}: Props) {
  const onKey = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') onPageChange(Math.min(pageCount, page + 1));
      if (event.key === 'ArrowRight') onPageChange(Math.max(1, page - 1));
    },
    [onClose, onPageChange, page, pageCount],
  );

  useEffect(() => {
    if (!open) return;
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onKey, open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-background/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="תצוגת מסמך בגודל מלא"
      dir="rtl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">תצוגת מסמך · גודל מלא</p>
        <Button type="button" size="sm" variant="outline" onClick={onClose} aria-label="סגירה">
          <X className="h-4 w-4" />
          סגירה
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <LeasePdfViewer
          file={file}
          page={page}
          pageCount={pageCount}
          fallbackText={fallbackText}
          onPageChange={onPageChange}
          compact={false}
          embedded
        />
      </div>
    </div>,
    document.body,
  );
}

/** Toolbar control to open fullscreen without blocking parent layout. */
export function LeasePdfExpandButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={onClick}
      aria-label="פתיחת המסמך בגודל מלא"
      title="גודל מלא"
      className={cn('gap-1', className)}
    >
      <Maximize2 className="h-4 w-4" />
      גודל מלא
    </Button>
  );
}

export { Minus, Plus };