import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';

type Props = {
  file: File | null;
  page: number;
  pageCount: number;
  fallbackText?: string | null;
  onPageChange: (page: number) => void;
  /** Compact toolbar + capped canvas height for wizard steps while scanning. */
  compact?: boolean;
  /** Inside fullscreen modal — skip outer chrome. */
  embedded?: boolean;
  onOpenFullscreen?: () => void;
  /** Fill parent column in review workbench (taller canvas). */
  panel?: boolean;
};

export function LeasePdfViewer({
  file,
  page,
  pageCount,
  fallbackText,
  onPageChange,
  compact = false,
  embedded = false,
  onOpenFullscreen,
  panel = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(compact ? 0.95 : panel ? 1.15 : 1.25);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!file || !canvasRef.current) {
        setError(
          fallbackText
            ? 'אין קובץ PDF מקורי להצגה. הטקסט שנקרא מהמסמך מוצג למטה.'
            : 'בחרו חוזה כדי להציג את המסמך.',
        );
        return;
      }
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        setError('תצוגת המסמך המקורי זמינה לקובצי PDF. לקבצים אחרים השתמשו באזור המתקדם.');
        return;
      }
      const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
      const isPdf = header.length >= 4 && header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
      if (!isPdf) {
        setError(
          fallbackText
            ? 'מסמך הדוגמה אינו קובץ PDF אמיתי. הטקסט שנקרא מוצג למטה.'
            : 'הקובץ אינו PDF תקין ולכן לא ניתן להציג אותו.',
        );
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const pdfjs = await import('pdfjs-dist');
        const { resolvePdfWorkerSrc } = await import('../../lib/aiLease/pdfWorker');
        pdfjs.GlobalWorkerOptions.workerSrc = resolvePdfWorkerSrc();
        const data = new Uint8Array(await file.arrayBuffer());
        const doc = await pdfjs.getDocument({ data }).promise;
        const safePage = Math.min(Math.max(1, page), doc.numPages);
        const pdfPage = await doc.getPage(safePage);
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) {
          await doc.destroy().catch(() => undefined);
          return;
        }
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          await doc.destroy().catch(() => undefined);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pdfPage.render({ canvasContext: ctx, viewport }).promise;
        await doc.destroy().catch(() => undefined);
      } catch {
        if (!cancelled) {
          setError(
            fallbackText
              ? 'לא ניתן להציג את עמודי ה-PDF. הטקסט שנקרא מהמסמך מוצג למטה.'
              : 'לא ניתן להציג את המסמך המקורי כרגע.',
          );
        }
      } finally {
        setBusy(false);
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [fallbackText, file, page, scale]);

  const fitWidth = () => setScale(compact ? 0.95 : 1.1);
  const fitPage = () => setScale(compact ? 0.95 : 1.35);
  const dense = compact || panel;

  return (
    <div className={cn('flex flex-col', dense ? 'gap-1.5' : 'gap-3')}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {!embedded ? <p className="text-sm font-medium">המסמך המקורי</p> : <span />}
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="עמוד קודם"
          >
            <ChevronRight className="h-4 w-4" />
            {dense ? null : 'עמוד קודם'}
          </Button>
          <span className="text-sm text-muted-foreground" data-testid="lease-pdf-current-page">
            {dense ? `${page}/${Math.max(pageCount, 1)}` : `עמוד ${page} מתוך ${Math.max(pageCount, 1)}`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            aria-label="עמוד הבא"
          >
            {dense ? null : 'עמוד הבא'}
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="הקטנה"
            onClick={() => setScale((cur) => Math.max(0.8, cur - 0.2))}
          >
            {dense ? '−' : 'הקטנה'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="הגדלה"
            onClick={() => setScale((cur) => Math.min(2.2, cur + 0.2))}
          >
            {dense ? '+' : 'הגדלה'}
          </Button>
          {dense ? null : (
            <>
              <Button type="button" size="sm" variant="outline" onClick={fitWidth}>
                התאמה לרוחב
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={fitPage}>
                עמוד שלם
              </Button>
            </>
          )}
          {!embedded && onOpenFullscreen ? (
            <Button type="button" size="sm" variant="outline" onClick={onOpenFullscreen} aria-label="גודל מלא">
              {dense ? 'מלא' : 'גודל מלא'}
            </Button>
          ) : null}
        </div>
      </div>
      {busy ? <p className="text-sm text-muted-foreground">טוען את המסמך...</p> : null}
      {error ? <p className="text-sm text-warning">{error}</p> : null}
      <div
        className={cn(
          'overflow-auto rounded-xl border border-border bg-white p-2 dark:bg-zinc-900',
          compact ? 'max-h-56' : panel ? 'min-h-[min(68vh,calc(100dvh-13rem))] max-h-[min(78vh,calc(100dvh-11rem))]' : 'max-h-[min(70vh,42rem)]',
        )}
      >
        <div
          className={cn('mx-auto max-w-full', onOpenFullscreen && !embedded && 'cursor-zoom-in')}
          onClick={() => onOpenFullscreen?.()}
          onKeyDown={(e) => {
            if (onOpenFullscreen && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onOpenFullscreen();
            }
          }}
          role={onOpenFullscreen && !embedded ? 'button' : undefined}
          tabIndex={onOpenFullscreen && !embedded ? 0 : undefined}
          aria-label={onOpenFullscreen && !embedded ? 'פתיחת המסמך בגודל מלא' : undefined}
        >
          <canvas ref={canvasRef} className="mx-auto max-w-full" />
        </div>
        {error && fallbackText ? (
          <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap p-3 text-base leading-7 text-foreground">
            {fallbackText}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
