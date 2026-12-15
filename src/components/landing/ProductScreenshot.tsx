import { cn } from '../../lib/utils';

type ProductScreenshotProps = {
  src: string;
  alt: string;
  caption: string;
  className?: string;
};

/** Real NexEstate UI capture (synthetic local/demo data) in a browser-style frame. */
export function ProductScreenshot({ src, alt, caption, className }: ProductScreenshotProps) {
  return (
    <figure className={cn('space-y-2', className)}>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/20 ring-1 ring-primary/10">
        <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-3 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" aria-hidden />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/60" aria-hidden />
          <span className="h-2.5 w-2.5 rounded-full bg-success/60" aria-hidden />
          <span className="flex-1 text-center text-[10px] font-medium text-muted-foreground">
            NexEstate · הדגמה
          </span>
        </div>
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="block w-full bg-background object-cover object-top"
        />
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}