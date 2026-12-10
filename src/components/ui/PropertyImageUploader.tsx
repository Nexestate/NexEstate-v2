import { GripVertical, ImagePlus, RefreshCw, Star, Trash2, Upload } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import {
  PROPERTY_IMAGE_ACCEPT,
  PROPERTY_IMAGE_MAX_COUNT,
  validatePropertyImageFile,
} from '../../lib/propertyImageRules';
import { Button } from './Button';

export type LocalPropertyImage = {
  id: string;
  file: File;
  previewUrl: string;
  status: 'pending' | 'error';
  error?: string;
  /** תמונה קיימת בשרת — לא מעלים מחדש */
  remoteId?: string;
};

export type PropertyImageUploaderValue = {
  items: LocalPropertyImage[];
  primaryIndex: number;
};

type Props = {
  value: PropertyImageUploaderValue;
  onChange: (next: PropertyImageUploaderValue) => void;
  disabled?: boolean;
  /** תצוגת קישורי URL כמתקדם */
  showUrlFallback?: boolean;
  urlFallback?: string;
  onUrlFallbackChange?: (text: string) => void;
  className?: string;
};

function newId() {
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function PropertyImageUploader({
  value,
  onChange,
  disabled,
  showUrlFallback,
  urlFallback = '',
  onUrlFallbackChange,
  className,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      const nextItems = [...value.items];
      let primaryIndex = value.primaryIndex;
      for (const file of list) {
        if (nextItems.length >= PROPERTY_IMAGE_MAX_COUNT) break;
        const err = validatePropertyImageFile(file);
        if (err) {
          nextItems.push({
            id: newId(),
            file,
            previewUrl: URL.createObjectURL(file),
            status: 'error',
            error: err,
          });
          continue;
        }
        nextItems.push({
          id: newId(),
          file,
          previewUrl: URL.createObjectURL(file),
          status: 'pending',
        });
      }
      if (value.items.length === 0 && nextItems.length > 0) primaryIndex = 0;
      onChange({ items: nextItems, primaryIndex });
    },
    [onChange, value.items, value.primaryIndex],
  );

  const removeAt = (index: number) => {
    const removed = value.items[index];
    if (removed?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(removed.previewUrl);
    const items = value.items.filter((_, i) => i !== index);
    let primaryIndex = value.primaryIndex;
    if (index === primaryIndex) primaryIndex = 0;
    else if (index < primaryIndex) primaryIndex -= 1;
    if (items.length === 0) primaryIndex = 0;
    else if (primaryIndex >= items.length) primaryIndex = items.length - 1;
    onChange({ items, primaryIndex });
  };

  const setPrimary = (index: number) => {
    onChange({ ...value, primaryIndex: index });
  };

  const move = (from: number, delta: number) => {
    const to = from + delta;
    if (to < 0 || to >= value.items.length) return;
    const items = [...value.items];
    const [row] = items.splice(from, 1);
    items.splice(to, 0, row);
    let primaryIndex = value.primaryIndex;
    if (primaryIndex === from) primaryIndex = to;
    else if (from < primaryIndex && to >= primaryIndex) primaryIndex -= 1;
    else if (from > primaryIndex && to <= primaryIndex) primaryIndex += 1;
    onChange({ items, primaryIndex });
  };

  const retry = (index: number) => {
    const item = value.items[index];
    if (!item) return;
    const err = validatePropertyImageFile(item.file);
    const items = [...value.items];
    items[index] = { ...item, status: err ? 'error' : 'pending', error: err ?? undefined };
    onChange({ ...value, items });
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div>
        <p className="text-sm font-medium">תמונות הנכס</p>
        <p className="text-xs text-muted-foreground">
          הוסיפו תמונות של הנכס ובחרו את התמונה הראשית. עד {PROPERTY_IMAGE_MAX_COUNT} תמונות, עד 8MB לכל
          תמונה (JPEG, PNG, WebP).
        </p>
      </div>

      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (!disabled && e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/30',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <Upload className="h-8 w-8 text-primary/70" aria-hidden />
        <p className="text-sm font-medium">גררו תמונות לכאן או לחצו לבחירה</p>
        <p className="text-xs text-muted-foreground">ניתן לבחור מספר תמונות — גם מהטלפון או במצלמה</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          <ImagePlus className="h-4 w-4" />
          בחירת תמונות
        </Button>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={PROPERTY_IMAGE_ACCEPT}
          capture="environment"
          multiple
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {value.items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {value.items.map((item, index) => (
            <li
              key={item.id}
              className={cn(
                'relative overflow-hidden rounded-xl border bg-card',
                index === value.primaryIndex ? 'border-primary ring-2 ring-primary/30' : 'border-border',
              )}
            >
              <img src={item.previewUrl} alt="" className="aspect-[4/3] w-full object-cover" />
              {index === value.primaryIndex ? (
                <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  <Star className="h-3 w-3 fill-current" />
                  ראשית
                </span>
              ) : null}
              {item.status === 'error' ? (
                <p className="bg-destructive/10 px-2 py-1 text-[10px] text-destructive">{item.error}</p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border p-1.5">
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    className="rounded-md p-1 hover:bg-muted"
                    aria-label="הזז למעלה"
                    disabled={disabled || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <GripVertical className="h-4 w-4 rotate-90" />
                  </button>
                  <button
                    type="button"
                    className="rounded-md p-1 hover:bg-muted"
                    aria-label="הזז למטה"
                    disabled={disabled || index === value.items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <GripVertical className="h-4 w-4 -rotate-90" />
                  </button>
                </div>
                <div className="flex gap-0.5">
                  {item.status === 'error' ? (
                    <button
                      type="button"
                      className="rounded-md p-1 text-primary hover:bg-muted"
                      aria-label="נסה שוב"
                      onClick={() => retry(index)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  ) : null}
                  {index !== value.primaryIndex ? (
                    <button
                      type="button"
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-muted"
                      onClick={() => setPrimary(index)}
                    >
                      ראשית
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rounded-md p-1 text-destructive hover:bg-muted"
                    aria-label="הסר תמונה"
                    onClick={() => removeAt(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {showUrlFallback && onUrlFallbackChange ? (
        <details className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground">קישורי תמונה (מתקדם)</summary>
          <textarea
            className="mt-2 min-h-16 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            placeholder="שורה לכל קישור"
            value={urlFallback}
            onChange={(e) => onUrlFallbackChange(e.target.value)}
            disabled={disabled}
          />
        </details>
      ) : null}
    </div>
  );
}

/** משגר URL מקישורים ידניים (לא נשמר ב-localStorage). */
export function parseImageUrlLines(text: string): string[] {
  return text
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
}