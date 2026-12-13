import { useEffect, useRef, useState } from 'react';
import { applyMoneyFieldChange, formatMoneyDisplay, sanitizeMoneyRaw } from '../../lib/moneyInput';
import { cn } from '../../lib/utils';

type Props = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  decimals?: 0 | 2;
  currencyLabel?: string;
  className?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Smaller control for table rows and compact finance lines. */
  dense?: boolean;
  name?: string;
  'aria-label'?: string;
};

export function MoneyInput({
  label,
  value,
  onChange,
  error,
  required,
  decimals = 0,
  currencyLabel = '₪',
  className,
  id,
  placeholder,
  disabled,
  dense,
  name,
  'aria-label': ariaLabel,
}: Props) {
  const inputId = id ?? label?.replace(/\s/g, '-');
  const [display, setDisplay] = useState(() => formatMoneyDisplay(value, decimals));
  const prevRaw = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value !== prevRaw.current) {
      prevRaw.current = value;
      setDisplay(formatMoneyDisplay(value, decimals));
    }
  }, [value, decimals]);

  const commit = (nextDisplay: string) => {
    const raw = sanitizeMoneyRaw(nextDisplay, decimals);
    prevRaw.current = raw;
    onChange(raw);
    setDisplay(formatMoneyDisplay(raw, decimals));
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
          {required ? <span className="text-destructive mr-1">*</span> : null}
        </label>
      ) : null}
      <div className="relative" dir="ltr">
        <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-muted-foreground">
          {currencyLabel}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="text"
          inputMode={decimals === 2 ? 'decimal' : 'numeric'}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn(
            'flex w-full rounded-xl border border-border bg-muted/50 text-foreground',
            dense ? 'h-9 ps-8 pe-2 text-xs' : 'h-11 ps-9 pe-3 text-sm',
            'text-end placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
            error && 'border-destructive',
          )}
          value={display}
          onChange={(e) => {
            const { raw, display: nextDisplay, caret } = applyMoneyFieldChange(
              e.target.value,
              e.target.selectionStart ?? e.target.value.length,
              decimals,
            );
            prevRaw.current = raw;
            onChange(raw);
            setDisplay(nextDisplay);
            requestAnimationFrame(() => {
              const el = inputRef.current;
              if (!el) return;
              const pos = Math.min(caret, el.value.length);
              el.setSelectionRange(pos, pos);
            });
          }}
          onBlur={() => commit(display)}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            e.preventDefault();
            commit(text);
          }}
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}