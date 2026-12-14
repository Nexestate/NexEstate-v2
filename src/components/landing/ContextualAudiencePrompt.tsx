import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../ui/Button';
import { VISITOR_ASSISTANT_OPEN_KEY } from './PublicVisitorAssistant';

const SENSITIVE_PREFIXES = ['/sign/', '/broker', '/buyer', '/admin', '/dashboard', '/reset-password'];

type PromptConfig = {
  title: string;
  body: string;
  contactPath: string;
};

function configForPath(pathname: string): PromptConfig | null {
  if (pathname.startsWith('/solutions/brokers')) {
    return {
      title: 'רוצים הדגמה למתווכים?',
      body: 'נשמח להראות את לוח הבקרה, הלידים והשיווק — בלי הרשמה מיידית.',
      contactPath: '/contact?type=demo&from=brokers',
    };
  }
  if (pathname.startsWith('/solutions/agencies')) {
    return {
      title: 'משרד תיווך?',
      body: 'בקשו מידע על ניהול צוות, פרופיל משרד והזמנות.',
      contactPath: '/contact?type=agency&from=agencies',
    };
  }
  if (pathname.startsWith('/solutions/managers') || pathname.startsWith('/solutions/owners')) {
    return {
      title: 'ניהול נכסים',
      body: 'שאלו על שוכרים, חוזים ומשימות — נחזור אליכם.',
      contactPath: '/contact?type=property_management',
    };
  }
  if (pathname === '/calculator' || pathname === '/prices') {
    return {
      title: 'צריכים ייעוץ לפני החלטה?',
      body: 'כלים אלה להערכה בלבד — ניתן לפנות לצוות לפרטים על המוצר.',
      contactPath: '/contact?type=general',
    };
  }
  if (pathname === '/' || pathname === '/solutions') {
    return {
      title: 'שאלה לפני הרשמה?',
      body: 'השאירו פנייה או בקשת הדגמה — ללא חשבון.',
      contactPath: '/contact?type=demo&from=home',
    };
  }
  return null;
}

function storageKey(pathname: string) {
  return `nexestate_prompt_dismiss_${pathname.split('?')[0]}`;
}

export function ContextualAudiencePrompt() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const cfg = configForPath(pathname);

  useEffect(() => {
    if (!cfg || SENSITIVE_PREFIXES.some((p) => pathname.startsWith(p))) {
      setOpen(false);
      return;
    }
    if (localStorage.getItem(storageKey(pathname))) return;
    if (sessionStorage.getItem(VISITOR_ASSISTANT_OPEN_KEY)) return;

    const t = window.setTimeout(() => {
      if (sessionStorage.getItem(VISITOR_ASSISTANT_OPEN_KEY)) return;
      setOpen(true);
    }, 14_000);

    const onFloat = () => setOpen(false);
    window.addEventListener('nexestate-float-panel', onFloat);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('nexestate-float-panel', onFloat);
    };
  }, [pathname, cfg]);

  if (!open || !cfg) return null;

  const dismiss = () => {
    localStorage.setItem(storageKey(pathname), String(Date.now()));
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-labelledby="audience-prompt-title"
      className="fixed bottom-20 end-4 z-40 w-[min(100vw-2rem,22rem)] rounded-2xl border border-border bg-card p-4 shadow-xl sm:bottom-6"
    >
      <div className="flex items-start justify-between gap-2">
        <p id="audience-prompt-title" className="text-sm font-bold">
          {cfg.title}
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
          aria-label="סגירה"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{cfg.body}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={cfg.contactPath}>
          <Button size="sm" className="rounded-full">
            השאירו פנייה
          </Button>
        </Link>
        <Button size="sm" variant="ghost" className="rounded-full" onClick={dismiss}>
          לא עכשיו
        </Button>
      </div>
    </div>
  );
}