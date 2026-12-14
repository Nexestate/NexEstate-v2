import { MessageCircle, Search, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import {
  VISITOR_ASSISTANT_FALLBACK,
  VISITOR_ASSISTANT_GREETING,
  VISITOR_ASSISTANT_OPTIONS,
  matchVisitorAssistantQuery,
  type VisitorAssistantOption,
} from '../../data/publicVisitorAssistantKb';

const HIDDEN_PREFIXES = ['/login', '/register', '/sign/', '/dashboard', '/broker', '/buyer', '/admin'];

export const VISITOR_ASSISTANT_OPEN_KEY = 'nexestate_visitor_assistant_open';

export function PublicVisitorAssistant() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<VisitorAssistantOption | null>(null);
  const [query, setQuery] = useState('');
  const [fallback, setFallback] = useState(false);
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const setOpenState = useCallback((next: boolean) => {
    setOpen(next);
    if (next) {
      sessionStorage.setItem(VISITOR_ASSISTANT_OPEN_KEY, '1');
      window.dispatchEvent(new CustomEvent('nexestate-float-panel'));
    } else {
      sessionStorage.removeItem(VISITOR_ASSISTANT_OPEN_KEY);
      setSelected(null);
      setQuery('');
      setFallback(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenState(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpenState]);

  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) {
    return null;
  }

  const runSearch = () => {
    const hit = matchVisitorAssistantQuery(query);
    if (hit) {
      setSelected(hit);
      setFallback(false);
    } else {
      setSelected(null);
      setFallback(true);
    }
  };

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] start-4 z-[95] flex flex-col items-start gap-2 sm:bottom-6">
      {open && (
        <div
          id={panelId}
          className="w-[min(100vw-2rem,22rem)] rounded-2xl border border-border/70 bg-card p-4 shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${panelId}-title`}
        >
          <div className="mb-3 flex items-start justify-between gap-2">
            <p id={`${panelId}-title`} className="text-sm font-semibold">
              עוזר אתר (מנחה אוטומטי)
            </p>
            <button
              type="button"
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted/60"
              onClick={() => setOpenState(false)}
              aria-label="סגור"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{VISITOR_ASSISTANT_GREETING}</p>
          <div className="mt-3 flex gap-2">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              placeholder="חיפוש בנושאים..."
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              aria-label="חיפוש בנושאי עזרה"
            />
            <button
              type="button"
              onClick={runSearch}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-white"
              aria-label="חפש"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
          {fallback && !selected && (
            <p className="mt-3 text-sm text-muted-foreground">{VISITOR_ASSISTANT_FALLBACK}</p>
          )}
          {selected ? (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-semibold">{selected.label}</p>
              <p className="text-sm leading-relaxed">{selected.answer}</p>
              {selected.link && (
                <Link
                  to={selected.link.to}
                  className="inline-block text-sm font-semibold text-primary hover:underline"
                  onClick={() => setOpenState(false)}
                >
                  {selected.link.label} →
                </Link>
              )}
              <button
                type="button"
                className="mt-2 text-xs text-muted-foreground underline"
                onClick={() => {
                  setSelected(null);
                  setFallback(false);
                }}
              >
                חזרה לנושאים
              </button>
            </div>
          ) : (
            !fallback && (
              <ul className="mt-3 flex max-h-[36vh] flex-col gap-1 overflow-y-auto" role="list">
                {VISITOR_ASSISTANT_OPTIONS.map((opt) => (
                  <li key={opt.id}>
                    <button
                      type="button"
                      className="w-full rounded-lg px-3 py-2 text-start text-sm font-medium hover:bg-primary/10"
                      onClick={() => {
                        setSelected(opt);
                        setFallback(false);
                      }}
                    >
                      {opt.label}
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
          <Link
            to="/contact"
            className="mt-3 block w-full rounded-xl border border-primary/30 bg-primary/5 py-2 text-center text-sm font-semibold text-primary"
            onClick={() => setOpenState(false)}
          >
            טופס פנייה מהירה
          </Link>
          <p className="mt-2 text-[10px] text-muted-foreground">אין גישה לנתונים פרטיים. לתמיכה אנושית — התחברו ופתחו פנייה.</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpenState(!open)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cn(
          'inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/30',
        )}
      >
        <MessageCircle className="h-4 w-4" aria-hidden />
        שאלות נפוצות
      </button>
    </div>
  );
}