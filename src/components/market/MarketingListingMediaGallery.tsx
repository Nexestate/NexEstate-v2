import { ChevronLeft, ChevronRight, ImageIcon, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bindMarketingVideoComplete } from '../../lib/marketingVideoComplete';
import type { PublicMarketingVideo } from '../../lib/services/publicMarketingService';
import { cn } from '../../lib/utils';
import { EmptyState } from '../ui/EmptyState';

type GalleryImage = { id: string; src: string };

type Props = {
  images: GalleryImage[];
  videos: PublicMarketingVideo[];
  className?: string;
  onVideoPlay?: (videoId: string) => void;
  onVideoComplete?: (videoId: string) => void;
};

type Slide =
  | { kind: 'image'; id: string; src: string }
  | { kind: 'video'; video: PublicMarketingVideo };

function MarketingListingVideo({
  video,
  onVideoPlay,
  onVideoComplete,
}: {
  video: PublicMarketingVideo;
  onVideoPlay?: (videoId: string) => void;
  onVideoComplete?: (videoId: string) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !onVideoComplete) return;
    return bindMarketingVideoComplete(el, () => onVideoComplete(video.id));
  }, [onVideoComplete, video.id]);
  return (
    <video
      ref={ref}
      key={video.id}
      src={video.src}
      poster={video.posterSrc ?? undefined}
      className="h-full w-full object-contain"
      controls
      playsInline
      preload="metadata"
      muted
      onPlay={() => onVideoPlay?.(video.id)}
    />
  );
}

export function MarketingListingMediaGallery({
  images,
  videos,
  className,
  onVideoPlay,
  onVideoComplete,
}: Props) {
  const slides: Slide[] = [
    ...images.map((i) => ({ kind: 'image' as const, id: i.id, src: i.src })),
    ...videos.map((v) => ({ kind: 'video' as const, video: v })),
  ];
  const [index, setIndex] = useState(0);
  const active = slides[index];

  const next = useCallback(() => setIndex((i) => (i + 1) % Math.max(1, slides.length)), [slides.length]);
  const prev = useCallback(
    () => setIndex((i) => (i - 1 + slides.length) % Math.max(1, slides.length)),
    [slides.length],
  );

  useEffect(() => {
    setIndex(0);
  }, [images.length, videos.length]);

  if (slides.length === 0) {
    return (
      <EmptyState
        icon={ImageIcon}
        className={cn('aspect-[4/3]', className)}
        title="אין מדיה לתצוגה"
      />
    );
  }

  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-black', className)}>
      <div className="relative aspect-[4/3] w-full sm:aspect-video">
        {active?.kind === 'image' ? (
          <img src={active.src} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : active?.kind === 'video' ? (
          <MarketingListingVideo
            video={active.video}
            onVideoPlay={onVideoPlay}
            onVideoComplete={onVideoComplete}
          />
        ) : null}
      </div>
      {slides.length > 1 ? (
        <>
          <button
            type="button"
            className="absolute start-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white"
            aria-label="קודם"
            onClick={prev}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <button
            type="button"
            className="absolute end-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white"
            aria-label="הבא"
            onClick={next}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.kind === 'image' ? s.id : s.video.id}
                type="button"
                aria-label={`שקף ${i + 1}`}
                className={cn(
                  'h-2 w-2 rounded-full bg-white/40',
                  i === index && 'w-6 bg-white',
                )}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      ) : null}
      {active?.kind === 'video' ? (
        <span className="absolute start-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs text-white">
          <Play className="h-3 w-3" />
          וידאו
        </span>
      ) : null}
    </div>
  );
}