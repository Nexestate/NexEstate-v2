import { ArrowDown, ArrowUp, Film, GripVertical, RefreshCw, Star, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  MARKETING_VIDEO_ACCEPT,
  MARKETING_VIDEO_MAX_COUNT,
  MARKETING_VIDEO_ROLE_LABELS,
  MARKETING_VIDEO_MAX_BYTES,
  validateMarketingVideoFile,
  type MarketingVideoRole,
} from '../../lib/marketingVideoRules';
import { probeVideoFilePlayability } from '../../lib/marketingVideoPlayability';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export type LocalMarketingVideo = {
  id: string;
  file?: File;
  previewUrl: string;
  posterFile?: File | null;
  posterPreview?: string;
  title: string;
  description: string;
  videoRole: MarketingVideoRole;
  reelPrimary: boolean;
  status: 'pending' | 'uploading' | 'ready' | 'error';
  error?: string;
  playabilityVerified?: boolean;
  remoteId?: string;
};

export type PropertyVideoUploaderValue = {
  items: LocalMarketingVideo[];
  primaryIndex: number;
};

type Props = {
  value: PropertyVideoUploaderValue;
  onChange: (next: PropertyVideoUploaderValue) => void;
  disabled?: boolean;
  className?: string;
};

function newId() {
  return `vid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function PropertyVideoUploader({ value, onChange, disabled, className }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const playabilityProbedRef = useRef<Set<string>>(new Set());
  const valueRef = useRef(value);
  valueRef.current = value;

  const updateItem = (id: string, patch: Partial<LocalMarketingVideo>) => {
    onChange({
      ...value,
      items: value.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    });
  };

  useEffect(() => {
    for (const item of value.items) {
      if (item.status !== 'uploading' || !item.file || playabilityProbedRef.current.has(item.id)) continue;
      playabilityProbedRef.current.add(item.id);
      const itemId = item.id;
      void probeVideoFilePlayability(item.file).then((result) => {
        const current = valueRef.current;
        onChange({
          ...current,
          items: current.items.map((i) => {
            if (i.id !== itemId) return i;
            if (result.outcome === 'decode_error') {
              return {
                ...i,
                status: 'error' as const,
                playabilityVerified: false,
                error:
                  'הסרטון לא ניתן לניגון בדפדפן זה. בדקו שמדובר ב-MP4 (H.264), WebM או MOV תקין.',
              };
            }
            if (result.outcome === 'ok') {
              return { ...i, status: 'pending' as const, playabilityVerified: true, error: undefined };
            }
            return {
              ...i,
              status: 'pending' as const,
              playabilityVerified: false,
              error:
                'בדיקת ניגון מקומית לא הושלמה — לפני פרסום נאמת שוב. אם הבעיה נמשכת, המרו ל-MP4 (H.264).',
            };
          }),
        });
      });
    }
  }, [value.items, onChange]);

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.items.length) return;
    const items = [...value.items];
    [items[index], items[target]] = [items[target]!, items[index]!];
    let primaryIndex = value.primaryIndex;
    if (primaryIndex === index) primaryIndex = target;
    else if (primaryIndex === target) primaryIndex = index;
    onChange({ items, primaryIndex });
  };

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      const nextItems = [...value.items];
      let primaryIndex = value.primaryIndex;
      for (const file of list) {
        if (nextItems.filter((i) => i.status !== 'error').length >= MARKETING_VIDEO_MAX_COUNT) break;
        const err = validateMarketingVideoFile(file);
        const previewUrl = URL.createObjectURL(file);
        if (err) {
          nextItems.push({
            id: newId(),
            file,
            previewUrl,
            title: file.name.replace(/\.[^.]+$/, ''),
            description: '',
            videoRole: 'primary',
            reelPrimary: false,
            status: 'error',
            error: err,
          });
          continue;
        }
        const role: MarketingVideoRole =
          file.name.toLowerCase().includes('reel') || file.name.toLowerCase().includes('vertical')
            ? 'vertical'
            : 'primary';
        nextItems.push({
          id: newId(),
          file,
          previewUrl,
          title: file.name.replace(/\.[^.]+$/, ''),
          description: '',
          videoRole: role,
          reelPrimary: role === 'vertical',
          status: 'uploading',
        });
      }
      if (value.items.length === 0 && nextItems.length > 0) primaryIndex = 0;
      onChange({ items: nextItems, primaryIndex });
    },
    [onChange, value.items, value.primaryIndex],
  );

  const removeItem = (index: number) => {
    const item = value.items[index];
    if (item?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
    const next = value.items.filter((_, i) => i !== index);
    let primaryIndex = value.primaryIndex;
    if (index === primaryIndex) primaryIndex = 0;
    else if (index < primaryIndex) primaryIndex -= 1;
    onChange({ items: next, primaryIndex: Math.max(0, Math.min(primaryIndex, next.length - 1)) });
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div
        className={cn(
          'rounded-2xl border border-dashed border-border/90 bg-muted/30 p-6 text-center transition-colors',
          dragOver && 'border-primary/50 bg-primary/5',
          disabled && 'pointer-events-none opacity-60',
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
      >
        <Film className="mx-auto h-10 w-10 text-primary/80" aria-hidden />
        <p className="mt-2 text-sm font-medium">סרטוני נכס</p>
        <p className="text-meta mx-auto mt-1 max-w-md text-xs">
          MP4 / WebM / MOV · עד {MARKETING_VIDEO_MAX_COUNT} סרטונים · מקסימום{' '}
          {Math.round(MARKETING_VIDEO_MAX_BYTES / (1024 * 1024))}MB לקובץ
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={MARKETING_VIDEO_ACCEPT}
          capture="environment"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={replaceRef}
          type="file"
          accept={MARKETING_VIDEO_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            const targetId = replaceTargetRef.current;
            if (file && targetId) {
              const previewUrl = URL.createObjectURL(file);
              onChange({
                ...value,
                items: value.items.map((i) =>
                  i.id === targetId
                    ? {
                        ...i,
                        file,
                        previewUrl,
                        status: 'pending' as const,
                        error: undefined,
                        playabilityVerified: undefined,
                      }
                    : i,
                ),
              });
            }
            e.target.value = '';
            replaceTargetRef.current = null;
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4 gap-2"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          בחרו או צלמו סרטון
        </Button>
      </div>

      {value.items.length > 0 ? (
        <ul className="space-y-3">
          {value.items.map((item, index) => (
            <li
              key={item.id}
              className="flex flex-col gap-3 rounded-2xl border border-border/90 bg-card/80 p-3 sm:flex-row"
            >
              <VideoThumb item={item} />
              <div className="min-w-0 flex-1 space-y-2">
                <ItemFields
                  item={item}
                  disabled={disabled}
                  onPatch={(patch) => updateItem(item.id, patch)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={value.primaryIndex === index ? 'default' : 'outline'}
                    className="gap-1"
                    disabled={disabled || item.status === 'error'}
                    onClick={() => onChange({ ...value, primaryIndex: index })}
                  >
                    <Star className="h-3.5 w-3.5" />
                    סרטון ראשי
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    disabled={disabled || index === 0}
                    onClick={() => moveItem(index, -1)}
                    aria-label="הזזה למעלה"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    disabled={disabled || index === value.items.length - 1}
                    onClick={() => moveItem(index, 1)}
                    aria-label="הזזה למטה"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  {item.remoteId ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      disabled={disabled}
                      onClick={() => {
                        replaceTargetRef.current = item.id;
                        replaceRef.current?.click();
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      החלפת קובץ
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1 text-destructive"
                    disabled={disabled}
                    onClick={() => removeItem(index)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    הסרה
                  </Button>
                </div>
                {item.status === 'uploading' ? (
                  <p className="text-xs text-primary">מעלים את הסרטון…</p>
                ) : null}
                {item.status === 'error' && item.error ? (
                  <p className="text-xs text-destructive">{item.error}</p>
                ) : null}
              </div>
              <GripVertical className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block" aria-hidden />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function VideoThumb({ item }: { item: LocalMarketingVideo }) {
  return (
    <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl bg-black sm:w-40">
      <video
        src={item.previewUrl}
        className="h-full w-full object-cover"
        muted
        playsInline
        preload="metadata"
        poster={item.posterPreview}
      />
      {item.status === 'uploading' ? (
        <span className="absolute inset-0 grid place-items-center bg-black/50 text-white">
          <RefreshCw className="h-6 w-6 animate-spin" />
        </span>
      ) : null}
    </div>
  );
}

function ItemFields({
  item,
  disabled,
  onPatch,
}: {
  item: LocalMarketingVideo;
  disabled?: boolean;
  onPatch: (patch: Partial<LocalMarketingVideo>) => void;
}) {
  return (
    <>
      <Input
        value={item.title}
        disabled={disabled}
        placeholder="כותרת הסרטון"
        onChange={(e) => onPatch({ title: e.target.value })}
      />
      <select
        className="h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm"
        disabled={disabled}
        value={item.videoRole}
        onChange={(e) => {
          const videoRole = e.target.value as MarketingVideoRole;
          onPatch({
            videoRole,
            reelPrimary: videoRole === 'vertical' ? item.reelPrimary : false,
          });
        }}
      >
        {(Object.keys(MARKETING_VIDEO_ROLE_LABELS) as MarketingVideoRole[]).map((key) => (
          <option key={key} value={key}>
            {MARKETING_VIDEO_ROLE_LABELS[key]}
          </option>
        ))}
      </select>
      {item.videoRole === 'vertical' ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={item.reelPrimary}
            disabled={disabled}
            onChange={(e) => onPatch({ reelPrimary: e.target.checked })}
          />
          הצג בפיד Reels
        </label>
      ) : null}
    </>
  );
}