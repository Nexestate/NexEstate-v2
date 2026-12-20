import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

type Props = {
  data: React.ReactNode;
  document: React.ReactNode;
  className?: string;
  initialRatio?: number;
};

export function LeaseImportSplitPane({ data, document, className, initialRatio = 58 }: Props) {
  const [ratio, setRatio] = useState(initialRatio);
  const [mobileTab, setMobileTab] = useState<'data' | 'doc'>('data');
  const dragging = useRef(false);

  const onMove = useCallback((clientX: number) => {
    const w = window.innerWidth;
    const pct = Math.min(72, Math.max(42, (clientX / w) * 100));
    setRatio(pct);
  }, []);

  useEffect(() => {
    const up = () => {
      dragging.current = false;
    };
    const move = (e: PointerEvent) => {
      if (!dragging.current) return;
      onMove(e.clientX);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointermove', move);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointermove', move);
    };
  }, [onMove]);

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="mb-2 flex gap-1 lg:hidden">
        <button
          type="button"
          className={cn(
            'flex-1 rounded-lg py-2 text-sm font-medium',
            mobileTab === 'data' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
          )}
          onClick={() => setMobileTab('data')}
        >
          נתוני חוזה
        </button>
        <button
          type="button"
          className={cn(
            'flex-1 rounded-lg py-2 text-sm font-medium',
            mobileTab === 'doc' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
          )}
          onClick={() => setMobileTab('doc')}
        >
          מסמך
        </button>
      </div>

      <div className="hidden min-h-[min(72vh,calc(100dvh-11rem))] flex-1 gap-0 lg:flex">
        <div
          data-testid="lease-import-data-pane"
          className="min-h-0 min-w-0 overflow-y-auto pe-2"
          style={{ width: `${ratio}%` }}
        >
          {data}
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="שינוי רוחב"
          className="w-1.5 shrink-0 cursor-col-resize bg-border/80 hover:bg-primary/40"
          onPointerDown={() => {
            dragging.current = true;
          }}
        />
        <div
          data-testid="lease-import-doc-pane"
          className="sticky top-2 min-h-0 min-w-0 self-start overflow-hidden"
          style={{ width: `${100 - ratio}%` }}
        >
          {document}
        </div>
      </div>

      <div className="lg:hidden">
        {mobileTab === 'data' ? (
          <div data-testid="lease-import-data-pane-mobile" className="max-h-[70vh] overflow-y-auto">
            {data}
          </div>
        ) : (
          <div data-testid="lease-import-doc-pane-mobile">{document}</div>
        )}
      </div>
    </div>
  );
}
