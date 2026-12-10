import { ChevronLeft } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ProcessFlowStep = {
  title: string;
  description?: string;
};

type Props = {
  steps: ProcessFlowStep[];
  className?: string;
  /** Vertical stack on narrow viewports (default true). */
  stackOnMobile?: boolean;
  /** Highlight current wizard step (0-based). */
  activeIndex?: number;
};

/**
 * RTL-aware horizontal process (right → left). Uses logical layout; chevrons are direction-only.
 */
export function ProcessFlowSteps({ steps, className, stackOnMobile = true, activeIndex }: Props) {
  if (!steps.length) return null;
  return (
    <ol
      className={cn(
        'flex list-none flex-col gap-3 p-0',
        stackOnMobile && 'sm:flex-row sm:flex-wrap sm:items-stretch sm:gap-2',
        !stackOnMobile && 'flex-row flex-wrap items-stretch gap-2',
        className,
      )}
      dir="rtl"
      aria-label="שלבי תהליך"
    >
      {steps.map((step, i) => (
        <li key={step.title} className="flex min-w-0 flex-1 items-stretch gap-2 sm:min-w-[8rem] sm:max-w-[14rem]">
          <div
            className={cn(
              'flex min-w-0 flex-1 flex-col rounded-xl border px-3 py-2',
              activeIndex === i
                ? 'border-primary/50 bg-primary/10'
                : activeIndex != null && i < activeIndex
                  ? 'border-border/80 bg-muted/30'
                  : 'border-border/80 bg-muted/20',
            )}
          >
            <span className="text-primary text-[10px] font-bold tabular-nums">שלב {i + 1}</span>
            <span className="text-sm font-medium leading-snug">{step.title}</span>
            {step.description ? (
              <span className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{step.description}</span>
            ) : null}
          </div>
          {i < steps.length - 1 ? (
            <span className="text-muted-foreground hidden shrink-0 self-center sm:inline-flex" aria-hidden>
              <ChevronLeft className="h-5 w-5" />
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}