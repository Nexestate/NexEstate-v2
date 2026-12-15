import { ArrowRight, MessageCircle, Search, Send, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import {
  VISITOR_ASSISTANT_FALLBACK,
  VISITOR_ASSISTANT_GREETING,
  VISITOR_ASSISTANT_OPTIONS,
  VISITOR_ASSISTANT_SUBTITLE,
  VISITOR_ASSISTANT_SUGGESTED_TOPICS,
  VISITOR_ASSISTANT_TITLE,
  matchVisitorAssistantQuery,
  visitorAssistantOptionById,
  type VisitorAssistantOption,
} from '../../data/publicVisitorAssistantKb';
import { PublicInquiryForm } from './PublicInquiryForm';

const HIDDEN_PREFIXES = ['/login', '/register', '/sign/', '/dashboard', '/broker', '/buyer', '/admin'];

export const VISITOR_ASSISTANT_OPEN_KEY = 'nexestate_visitor_assistant_open';
export const VISITOR_ASSISTANT_OPEN_EVENT = 'nexestate-open-visitor-assistant';

type OpenAssistantDetail = { topicId?: string; inquiry?: boolean };

export function openVisitorAssistant(detail: OpenAssistantDetail = {}) {
  sessionStorage.setItem(VISITOR_ASSISTANT_OPEN_KEY, '1');
  window.dispatchEvent(new CustomEvent(VISITOR_ASSISTANT_OPEN_EVENT, { detail }));
}

type PanelView = 'topics' | 'answer' | 'inquiry';

export function PublicVisitorAssistant() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PanelView>('topics');
  const [selected, setSelected] = useState<VisitorAssistantOption | null>(null);
  const [query, setQuery] = useState('');
  const [fallback, setFallback] = useState(false);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const resetContent = useCallback(() => {
    setSelected(null);
    setQuery('');
    setFallback(false);
    setShowAllTopics(false);
    setView('topics');
  }, []);

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (next) {
        sessionStorage.setItem(VISITOR_ASSISTANT_OPEN_KEY, '1');
        window.dispatchEvent(new CustomEvent('nexestate-float-panel'));
      } else {
        sessionStorage.removeItem(VISITOR_ASSISTANT_OPEN_KEY);
        resetContent();
      }
    },
    [resetContent],
  );

  const applyOpenDetail = useCallback(
    (detail?: OpenAssistantDetail) => {
      setOpenState(true);
      if (detail?.inquiry) {
        setView('inquiry');
        setSelected(null);
        setFallback(false);
        return;
      }
      if (detail?.topicId) {
        const hit = visitorAssistantOptionById(detail.topicId);
        if (hit) {
          setSelected(hit);
          setView('answer');
          setFallback(false);
          return;
        }
      }
      setView('topics');
    },
    [setOpenState],
  );

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenAssistantDetail>).detail;
      applyOpenDetail(detail);
    };
    window.addEventListener(VISITOR_ASSISTANT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(VISITOR_ASSISTANT_OPEN_EVENT, onOpen);
  }, [applyOpenDetail]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenState(false);
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [open, setOpenState]);

  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) {
    return null;
  }

  const runSearch = () => {
    const hit = matchVisitorAssistantQuery(query);
    if (hit) {
      setSelected(hit);
      setFallback(false);
      setView('answer');
    } else {
      setSelected(null);
      setFallback(true);
      setView('topics');
    }
  };

  const selectTopic = (opt: VisitorAssistantOption) => {
    setSelected(opt);
    setFallback(false);
    setView('answer');
  };

  const topicList = showAllTopics ? VISITOR_ASSISTANT_OPTIONS : VISITOR_ASSISTANT_SUGGESTED_TOPICS;

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] start-4 z-[95] flex flex-col items-start gap-2 sm:bottom-6">
      {open && (
        <div
          id={panelId}
          className="flex max-h-[min(78vh,36rem)] w-[min(100vw-1.5rem,24rem)] flex-col overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${panelId}-title`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border/60 bg-primary/10 px-4 py-3">
            <div className="min-w-0">
              <p id={`${panelId}-title`} className="text-sm font-bold leading-snug text-foreground">
                {VISITOR_ASSISTANT_TITLE}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{VISITOR_ASSISTANT_SUBTITLE}</p>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              onClick={() => setOpenState(false)}
              aria-label="סגור"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {view !== 'inquiry' && (
              <>
                <p className="text-sm leading-relaxed text-foreground/90">{VISITOR_ASSISTANT_GREETING}</p>
                <div className="mt-3 flex gap-2">
                  <input
                    ref={inputRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                    placeholder="כתבו שאלה או מילה לחיפוש…"
                    className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
                    aria-label="חיפוש בנושאי עזרה"
                  />
                  <button
                    type="button"
                    onClick={runSearch}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-white"
                    aria-label="חפש"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}

            {view === 'inquiry' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">טופס פנייה מהירה</p>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline"
                    onClick={() => setView('topics')}
                  >
                    <ArrowRight className="h-3.5 w-3.5 rotate-180" aria-hidden />
                    חזרה
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  הפנייה נשמרת לצוות NexEstate בלבד. מענה אוטומטי זה אינו תמיכה חיה.
                </p>
                <PublicInquiryForm
                  inquiryType="general"
                  sourcePath="/help?from=assistant-quick-inquiry"
                  defaultSubject="פנייה מהעוזר הדיגיטלי"
                  compact
                />
                <Link
                  to="/contact?from=assistant"
                  className="block text-center text-xs font-semibold text-primary underline"
                  onClick={() => setOpenState(false)}
                >
                  מעבר לטופס המלא
                </Link>
              </div>
            ) : null}

            {view === 'answer' && selected ? (
              <div className="mt-4 space-y-3 rounded-xl border border-border/70 bg-background/60 p-3">
                <p className="text-sm font-semibold">{selected.label}</p>
                <p className="text-sm leading-relaxed text-foreground/90">{selected.answer}</p>
                {selected.link && (
                  <Link
                    to={selected.link.to}
                    className="inline-flex text-sm font-semibold text-primary hover:underline"
                    onClick={() => setOpenState(false)}
                  >
                    {selected.link.label} ←
                  </Link>
                )}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline"
                  onClick={() => {
                    setSelected(null);
                    setFallback(false);
                    setView('topics');
                  }}
                >
                  <ArrowRight className="h-3.5 w-3.5 rotate-180" aria-hidden />
                  חזרה לנושאים
                </button>
              </div>
            ) : null}

            {view === 'topics' ? (
              <div className="mt-4 space-y-2">
                {fallback ? <p className="text-sm text-muted-foreground">{VISITOR_ASSISTANT_FALLBACK}</p> : null}
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">נושאים מוצעים</p>
                <ul className="flex flex-col gap-1.5" role="list">
                  {topicList.map((opt) => (
                    <li key={opt.id}>
                      <button
                        type="button"
                        className="w-full rounded-xl border border-transparent bg-muted/40 px-3 py-2.5 text-start text-sm font-medium leading-snug hover:border-primary/30 hover:bg-primary/10"
                        onClick={() => selectTopic(opt)}
                      >
                        {opt.label}
                      </button>
                    </li>
                  ))}
                </ul>
                {!showAllTopics ? (
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary underline"
                    onClick={() => setShowAllTopics(true)}
                  >
                    הצגת כל הנושאים
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {view !== 'inquiry' ? (
            <div className="border-t border-border/60 px-4 py-3">
              <button
                type="button"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-white"
                onClick={() => setView('inquiry')}
              >
                <Send className="h-4 w-4" aria-hidden />
                טופס פנייה מהירה
              </button>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                מענה אוטומטי מבוסס נושאים מוכנים — לא בינה מלאכותית ולא נציג אנושי בזמן אמת.
              </p>
              <Link
                to="/help"
                className="mt-1 block text-center text-xs font-semibold text-primary underline"
                onClick={() => setOpenState(false)}
              >
                למרכז העזרה
              </Link>
            </div>
          ) : null}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpenState(!open)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cn(
          'inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/35',
        )}
      >
        <MessageCircle className="h-4 w-4" aria-hidden />
        העוזר הדיגיטלי
      </button>
    </div>
  );
}
