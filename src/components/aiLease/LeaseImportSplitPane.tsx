import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

type Props = {
  data: React.ReactNode;
  document: React.ReactNode;
  toolbar?: React.ReactNode;
  className?: string;
  initialRatio?: number;
};

export const SHOW_LEASE_DOCUMENT_EVENT = 'nexestate:lease-import-show-document';

const DESKTOP_QUERY = '(min-width: 1024px)';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

export function LeaseImportSplitPane({ data, document, toolbar, className, initialRatio = 58 }: Props) {
  const [ratio, setRatio] = useState(initialRatio);
  const [mobileTab, setMobileTab] = useState<'data' | 'doc'>('data');
  const dragging = useRef(false);
  const isDesktop = useIsDesktop();

  useEffect(() => {
    const show = () => setMobileTab('doc');
    window.addEventListener(SHOW_LEASE_DOCUMENT_EVENT, show);
    return () => window.removeEventListener(SHOW_LEASE_DOCUMENT_EVENT, show);
  }, []);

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

  if (isDesktop) {
    return (
      <div className={cn('flex min-h-0 flex-col', className)}>
        <div className="flex min-h-[min(72vh,calc(100dvh-11rem))] flex-1 gap-0">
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
            className="sticky top-2 z-10 min-h-0 min-w-0 self-start overflow-hidden bg-card"
            style={{ width: `${100 - ratio}%` }}
          >
            {document}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {toolbar ? <div className="mb-2">{toolbar}</div> : null}
      <div className="mb-2 flex gap-1">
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

      <div>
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
