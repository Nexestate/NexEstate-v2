import { FINANCE_FIELD_COMPACT_CLASS } from './financeFieldClass';

type DateRangeProps = {
  from: string;
  to: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  className?: string;
};

/** Compact from/to date row with visible Hebrew labels (RTL). */
export function FinanceDateRangeFilters({ from, to, onFromChange, onToChange, className }: DateRangeProps) {
  return (
    <div className={`flex flex-wrap items-end gap-2 ${className ?? ''}`}>
      <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 text-xs sm:max-w-[11rem]">
        <span className="font-medium text-muted-foreground">מתאריך</span>
        <input
          type="date"
          className={FINANCE_FIELD_COMPACT_CLASS}
          value={from}
          onChange={(e) => onFromChange(e.target.value)}
        />
      </label>
      <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 text-xs sm:max-w-[11rem]">
        <span className="font-medium text-muted-foreground">עד תאריך</span>
        <input
          type="date"
          className={FINANCE_FIELD_COMPACT_CLASS}
          value={to}
          onChange={(e) => onToChange(e.target.value)}
        />
      </label>
    </div>
  );
}