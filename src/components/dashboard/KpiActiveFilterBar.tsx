import { Button } from '../ui/Button';

type Props = {
  label: string;
  onClear: () => void;
  className?: string;
};

/** Shown when a KPI drill-down filter is active — mobile-friendly clear affordance. */
export function KpiActiveFilterBar({ label, onClear, className }: Props) {
  return (
    <p
      id="kpi-active-filter-bar"
      className={`flex flex-wrap items-center gap-2 text-sm text-muted-foreground ${className ?? ''}`}
      role="status"
    >
      <span>
        מציג: <span className="font-medium text-foreground">{label}</span>
      </span>
      <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-primary" onClick={onClear}>
        נקה סינון
      </Button>
    </p>
  );
}