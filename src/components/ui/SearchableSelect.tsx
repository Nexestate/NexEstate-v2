import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { searchRecords, type SearchableRecord } from '../../lib/searchMatch';
import { cn } from '../../lib/utils';

type Option = SearchableRecord & { create?: boolean };

type Props = {
  label: string;
  value: string | null;
  options: SearchableRecord[];
  placeholder?: string;
  emptyLabel?: string;
  createLabel?: string;
  onChange: (id: string | null, option?: SearchableRecord | null) => void;
  onCreate?: () => void;
  disabled?: boolean;
};

export function SearchableSelect({
  label,
  value,
  options,
  placeholder = 'הקלידו לחיפוש',
  emptyLabel = 'אין תוצאות',
  createLabel,
  onChange,
  onCreate,
  disabled = false,
}: Props) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((row) => row.id === value) ?? null;
  const [query, setQuery] = useState(selected?.title ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    setQuery(selected?.title ?? '');
  }, [selected?.title, value]);

  const results = useMemo(() => searchRecords(options, query, 12), [options, query]);
  const rows: Option[] = createLabel && onCreate ? [...results, { id: '__create__', title: createLabel, create: true }] : results;

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (row: Option) => {
    if (row.create) {
      onCreate?.();
      setOpen(false);
      return;
    }
    onChange(row.id, row);
    setQuery(row.title);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1">
      <label htmlFor={inputId} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={inputId}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        placeholder={placeholder}
        value={query}
        disabled={disabled}
        onFocus={() => {
          if (!disabled) setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          if (!e.target.value.trim()) onChange(null, null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((cur) => Math.min(rows.length - 1, cur + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((cur) => Math.max(0, cur - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const row = rows[active];
            if (row) pick(row);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {selected?.subtitle ? <p className="text-xs text-muted-foreground">{selected.subtitle}</p> : null}
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-card p-1 shadow-lg"
        >
          {rows.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">{emptyLabel}</li>
          ) : (
            rows.map((row, idx) => (
              <li key={row.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={row.id === value}
                  className={cn(
                    'flex w-full flex-col rounded-lg px-3 py-2 text-start text-sm',
                    idx === active ? 'bg-primary/10 text-foreground' : 'hover:bg-muted',
                  )}
                  onMouseEnter={() => setActive(idx)}
                  onClick={() => pick(row)}
                >
                  <span className="font-medium">{row.title}</span>
                  {row.subtitle ? <span className="text-xs text-muted-foreground">{row.subtitle}</span> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
