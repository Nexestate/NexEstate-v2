import { useRentDisplay } from '../../contexts/RentDisplayContext';
import { cn } from '../../lib/utils';

export function RentDisplayToggle({ className }: { className?: string }) {
  const { showIncludingVat, setShowIncludingVat, modeLabel } = useRentDisplay();

  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-xl border border-border/80 bg-card/80 px-3 py-2 text-xs font-medium text-foreground',
        className,
      )}
    >
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
        checked={showIncludingVat}
        onChange={(e) => setShowIncludingVat(e.target.checked)}
        aria-label="כולל מע״מ"
      />
      <span className="whitespace-nowrap max-[379px]:hidden">{modeLabel}</span>
      <span className="hidden whitespace-nowrap max-[379px]:inline" aria-hidden>
        מע״מ
      </span>
    </label>
  );
}