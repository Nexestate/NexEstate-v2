import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';

type GlobalPortfolioBannerProps = {
  /** e.g. "יחידות", "שוכרים" */
  moduleLabel: string;
  globalPath: string;
};

/** Explains portfolio-wide view while property-centric IA is primary. */
export function GlobalPortfolioBanner({ moduleLabel, globalPath }: GlobalPortfolioBannerProps) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-muted/30 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span>
          תצוגת {moduleLabel} מרוכזת מכל הנכסים המורשים. לעבודה שוטפת עבור נכס בודד, היכנסו דרך{' '}
          <Link to="/broker/properties" className="font-medium text-primary hover:underline">
            נכסים מנוהלים
          </Link>
          .
        </span>
      </p>
      <Link
        to={globalPath}
        className="text-link shrink-0 text-xs font-medium hover:underline"
      >
        קישור ישיר לתצוגה זו
      </Link>
    </div>
  );
}