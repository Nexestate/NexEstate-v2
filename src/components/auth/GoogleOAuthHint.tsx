import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';

interface GoogleOAuthHintProps {
  defaultOpen?: boolean;
}

export function GoogleOAuthHint({ defaultOpen = false }: GoogleOAuthHintProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (!isSupabaseConfigured) return null;

  return (
    <div className="mt-4 rounded-xl border border-warning/30 bg-warning/5 text-start">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-warning"
      >
        <span>ההתחברות עם Google לא הושלמה</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-3 border-t border-warning/20 px-4 py-3 text-sm text-muted-foreground">
          <p>נסו שוב, התחברו עם דוא״ל וסיסמה, או פנו לתמיכה אם התקלה נמשכת.</p>
        </div>
      )}
    </div>
  );
}
