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
    <p className="flex items-start gap-2 px-1 text-sm text-muted-foreground">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
      <span>
        תצוגת {moduleLabel} מכל הנכסים המורשים. לעבודה על נכס בודד היכנסו דרך{' '}
        <Link to="/broker/properties" className="font-medium text-primary hover:underline">
          נכסים מנוהלים
        </Link>
        .
      </span>
      <span className="sr-only">{globalPath}</span>
    </p>
  );
}