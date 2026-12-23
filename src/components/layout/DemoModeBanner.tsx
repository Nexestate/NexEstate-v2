import { FlaskConical } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

/** Visible only when Supabase is not configured (local/demo). Production builds must not show this. */
export function DemoModeBanner() {
  const { isDemoMode } = useAuth();
  if (!isDemoMode) return null;

  return (
    <div
      role="status"
      className="border-b border-amber-700/40 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-50"
    >
      <span className="inline-flex items-center justify-center gap-2 font-medium">
        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden />
        מצב הדגמה — הנתונים המוצגים הם להדגמה בלבד ואינם נתוני לקוח אמיתיים
      </span>
    </div>
  );
}