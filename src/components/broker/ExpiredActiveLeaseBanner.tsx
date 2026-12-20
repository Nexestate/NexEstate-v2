import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';

type Props = {
  count: number;
  onFilterExpired: () => void;
};

/** מפריד תפוסת יחידה מתוקף חוזה — בלי שינוי אוטומטי לנתונים. */
export function ExpiredActiveLeaseBanner({ count, onFilterExpired }: Props) {
  if (count <= 0) return null;

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm md:flex-row md:items-center md:justify-between"
      role="status"
    >
      <div className="flex gap-2">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
        <div>
          <p className="font-medium text-foreground">
            {count} חוזים מסומנים «פעיל» אך תאריך הסיום כבר עבר
          </p>
          <p className="text-meta mt-1 max-w-2xl">
            תפוסת היחידה והשוכר בנכס אינה משתנה אוטומטית. דמי שכירות חוזיים עשויים להופיע בדוחות עד חידוש
            או עדכון סטטוס החוזה. הכנסה בפועל מבוססת על תשלומים שנרשמו.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onFilterExpired}
          className="rounded-lg bg-destructive/15 px-3 py-1.5 text-xs font-medium hover:bg-destructive/25"
        >
          הצג רשימה
        </button>
        <Link
          to="/broker/leases?filter=renewal"
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted/50"
        >
          חוזים לחידוש
        </Link>
      </div>
    </div>
  );
}