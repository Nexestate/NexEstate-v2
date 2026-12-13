import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';
import { ProcessFlowSteps, type ProcessFlowStep } from './ProcessFlowSteps';

type Props = {
  stepIndex: number;
  steps: readonly string[] | ProcessFlowStep[];
  children: ReactNode;
  onBack: () => void;
  onNext: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  showNext?: boolean;
  nextLabel?: string;
  nextDisabled?: boolean;
  footerLeading?: ReactNode;
  className?: string;
};

/** Mobile: compact step line + progress + fields. Desktop: full horizontal step rail (non-clickable). */
export function WizardStepChrome({
  stepIndex,
  steps,
  children,
  onBack,
  onNext,
  backLabel = 'הקודם',
  backDisabled,
  showNext = true,
  nextLabel,
  nextDisabled,
  footerLeading,
  className,
}: Props) {
  const normalized: ProcessFlowStep[] = steps.map((s) => (typeof s === 'string' ? { title: s } : s));
  const total = normalized.length;
  const title = normalized[stepIndex]?.title ?? '';
  const headingId = useId();
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    const target = el.querySelector<HTMLElement>(`#${CSS.escape(headingId)}`) ?? el;
    target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [stepIndex, headingId]);

  const progress = total > 0 ? Math.round(((stepIndex + 1) / total) * 100) : 0;

  return (
    <div className={cn('flex min-h-0 flex-col gap-4', className)}>
      <div className="sm:hidden space-y-2" aria-live="polite">
        <p className="text-sm font-medium text-foreground">
          שלב {stepIndex + 1} מתוך {total} — {title}
        </p>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label={`התקדמות ${progress} אחוז`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="hidden sm:block">
        <ProcessFlowSteps activeIndex={stepIndex} steps={normalized} stackOnMobile={false} />
      </div>

      <div ref={formRef} className="min-h-0 flex-1 space-y-4">
        <h2 id={headingId} className="sr-only sm:not-sr-only sm:text-lg sm:font-semibold">
          {title}
        </h2>
        {children}
      </div>

      <div
        className={cn(
          'sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 px-1 pt-3 backdrop-blur-sm',
          'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {footerLeading}
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            disabled={backDisabled ?? (stepIndex === 0 && backLabel === 'הקודם')}
          >
            {stepIndex > 0 || backLabel !== 'הקודם' ? <ChevronRight className="h-4 w-4" aria-hidden /> : null}
            {backLabel}
          </Button>
        </div>
        {showNext ? (
          <Button type="button" onClick={onNext} disabled={nextDisabled}>
            {nextLabel ?? (stepIndex >= total - 1 ? 'סיום' : 'המשך')}
            {stepIndex < total - 1 ? <ChevronLeft className="h-4 w-4" aria-hidden /> : null}
          </Button>
        ) : null}
      </div>
    </div>
  );
}