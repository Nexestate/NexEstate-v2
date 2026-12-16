import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { getDashboardPath } from '../lib/roles';
import type { UserRole } from '../types';
import { Button } from './ui/Button';

/** Authenticated user hit a role-gated route — do not silently dump to another dashboard. */
export function AccessDenied({ role }: { role: UserRole }) {
  const home = getDashboardPath(role);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center" dir="rtl">
      <ShieldAlert className="h-12 w-12 text-warning" aria-hidden />
      <h1 className="text-xl font-semibold">אין הרשאה לעמוד זה</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        האזור מיועד למנהלי מערכת מורשים בלבד. אם אתם מצפים לגשת לפניות מהאתר או לתמיכה, התחברו עם חשבון אדמין או פנו למנהל
        המערכת — ההרשאות לא משתנות אוטומטית.
      </p>
      <Link to={home}>
        <Button>חזרה ללוח הבקרה שלי</Button>
      </Link>
    </div>
  );
}
