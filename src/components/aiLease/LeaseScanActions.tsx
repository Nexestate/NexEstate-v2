import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, ScanLine, Wand2 } from 'lucide-react';
import { Button } from '../ui/Button';

type Props = {
  page: number;
  pageCount: number;
  pageRescan: { page: number; startedAt: number } | null;
  disabled?: boolean;
  messageHe?: string | null;
  onRescanPage: (page: number) => void;
  onCancelPageRescan: () => void;
  onReparse: () => void;
  onFullRescan: () => void;
};

function useElapsedSeconds(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
}

export function LeaseScanActions({
  page,
  pageCount,
  pageRescan,
  disabled,
  messageHe,
  onRescanPage,
  onCancelPageRescan,
  onReparse,
  onFullRescan,
}: Props) {
  const [confirmFull, setConfirmFull] = useState(false);
  const elapsed = useElapsedSeconds(pageRescan?.startedAt ?? null);
  const busy = Boolean(pageRescan) || disabled;

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card px-3 py-2" data-testid="lease-scan-actions">
      {pageRescan ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
          <span>
            סורק את עמוד {pageRescan.page} · {elapsed} שניות
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={onCancelPageRescan}>
            ביטול
          </Button>
        </div>
      ) : confirmFull ? (
        <div className="space-y-2 text-sm" role="alertdialog" aria-label="סריקה מחדש של כל המסמך">
          <p>
            כל {pageCount} העמודים ייסרקו מחדש. ערכים שאישרת או תיקנת יישמרו, וסתירות יוצגו לבחירה.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setConfirmFull(false);
                onFullRescan();
              }}
            >
              סריקה מחדש
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirmFull(false)}>
              ביטול
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onRescanPage(page)}>
            <ScanLine className="h-4 w-4" aria-hidden />
            סריקת עמוד {page}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReparse}>
            <Wand2 className="h-4 w-4" aria-hidden />
            עיבוד מחדש בלי סריקה
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmFull(true)}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            סריקה מחדש של כל המסמך
          </Button>
        </div>
      )}
      {messageHe && !pageRescan ? <p className="text-sm text-muted-foreground">{messageHe}</p> : null}
    </div>
  );
}
