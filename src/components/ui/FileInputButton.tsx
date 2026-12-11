import { CheckCircle2, ImageIcon, Loader2, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

interface FileInputButtonProps {
  label: string;
  accept?: string;
  /** Upload/handle the file; throw to show the localized error. */
  onSelect: (file: File) => Promise<void> | void;
  /** A file already stored for this field (e.g. saved storage path). */
  hasExisting?: boolean;
  previewUrl?: string | null;
  buttonLabel?: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
  /** `select`: the file is only chosen here and uploaded later by the form. */
  mode?: 'upload' | 'select';
}

/**
 * Native file inputs render "Choose file / No file chosen" in the browser's UI language
 * (e.g. Russian on a Russian-locale phone) regardless of page language, so the native control
 * stays visually hidden and all visible text is ours.
 */
export function FileInputButton({
  label,
  accept,
  onSelect,
  hasExisting = false,
  previewUrl,
  buttonLabel,
  hint,
  disabled,
  className,
  mode = 'upload',
}: FileInputButtonProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const handleChange = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setState('busy');
    if (file.type.startsWith('image/')) setLocalPreview(URL.createObjectURL(file));
    try {
      await onSelect(file);
      setState('done');
    } catch {
      setState('error');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const preview = localPreview ?? previewUrl ?? null;
  const isImage = !accept || accept.includes('image');
  const status =
    state === 'busy'
      ? 'מעלה…'
      : state === 'error'
        ? 'ההעלאה נכשלה. נסו שוב או בחרו קובץ אחר.'
        : state === 'done'
          ? mode === 'select'
            ? `נבחר: ${fileName}`
            : 'הקובץ הועלה'
          : fileName
            ? fileName
            : hasExisting
              ? 'קובץ קיים שמור'
              : 'לא נבחר קובץ';

  return (
    <div className={cn('space-y-1.5', className)}>
      <span className="block text-sm font-medium text-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-2.5">
        {isImage ? (
          <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
            {preview ? (
              <img src={preview} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="h-5 w-5" aria-hidden />
            )}
          </div>
        ) : null}
        <div className="min-w-[6rem] flex-1">
          <p
            className={cn(
              'truncate text-xs',
              state === 'error' ? 'text-destructive' : state === 'done' ? 'text-success' : 'text-muted-foreground',
            )}
            role={state === 'error' ? 'alert' : undefined}
            aria-live="polite"
          >
            {state === 'done' ? <CheckCircle2 className="me-1 inline h-3.5 w-3.5" aria-hidden /> : null}
            {status}
          </p>
          {hint ? <p className="text-meta mt-0.5 text-[11px]">{hint}</p> : null}
        </div>
        <label
          htmlFor={id}
          className={cn(
            'inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-primary/60',
            (disabled || state === 'busy') && 'pointer-events-none opacity-60',
          )}
        >
          {state === 'busy' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="h-4 w-4" aria-hidden />
          )}
          {buttonLabel ?? (hasExisting || fileName ? 'החלפה' : 'בחירת קובץ')}
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept={accept}
            disabled={disabled || state === 'busy'}
            className="sr-only"
            aria-label={label}
            onChange={(e) => void handleChange(e.target.files?.[0])}
          />
        </label>
      </div>
    </div>
  );
}
