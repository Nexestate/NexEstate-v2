import { useMemo, useState, type CSSProperties } from 'react';
import { BrandUiShowcase } from '../components/brandPreview/BrandUiShowcase';
import { BRAND_KITS, brandKitById, type BrandKitId, type BrandKitTokens } from '../components/brandPreview/brandKits';
import { cn } from '../lib/utils';

const LEGACY_LABELS = [
  { id: 'legacy-a', title: 'ארכיון A — plot (לא נבחר)' },
  { id: 'legacy-b', title: 'ארכיון B — keystone (לא נבחר)' },
  { id: 'legacy-c', title: 'ארכיון C — floorplan (לא נבחר)' },
] as const;

export function BrandPreviewPage() {
  const [kitId, setKitId] = useState<BrandKitId>('n4');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const kit = useMemo(() => brandKitById(kitId), [kitId]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6" dir="rtl">
      <header className="space-y-2 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <p className="text-sm text-muted-foreground">
          Preview בלבד — <strong className="text-foreground">האתר החי לא משתמש במיתוג זה</strong>
        </p>
        <h1 className="text-page-title">כיווני מיתוג חדשים (גל 2026)</h1>
        <p className="text-meta max-w-3xl">
          שישה כיוונים שונים במהותם מהחלופות הישנות A/B/C. לכל אחד: לוגו, סמל, פביקון, מונוכרום, מצב בהיר/כהה,
          תפריט ומסך התחברות.
        </p>
        <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {BRAND_KITS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={cn(
                'flex items-center gap-3 rounded-xl border px-3 py-3 text-start text-sm transition-colors',
                kitId === option.id ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background hover:bg-muted/40',
              )}
              onClick={() => setKitId(option.id)}
            >
              <img src={option.faviconSvg} alt="" className="h-9 w-9 shrink-0 rounded-lg border border-border bg-background p-1" />
              <span>
                <span className="block font-medium text-foreground">{option.titleHe}</span>
                <span className="block text-xs text-muted-foreground">{option.subtitleHe}</span>
              </span>
            </button>
          ))}
        </div>
        <BrandAssetRow kit={kit} mode={mode} />
      </header>

      <BrandUiShowcase kit={kit} mode={mode} onModeChange={setMode} />

      <details className="rounded-2xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">חלופות קודמות (A/B/C) — לא בחירה</summary>
        <ul className="mt-3 list-disc space-y-1 ps-5">
          {LEGACY_LABELS.map((l) => (
            <li key={l.id}>{l.title}</li>
          ))}
        </ul>
      </details>
    </main>
  );
}

function BrandAssetRow({ kit, mode }: { kit: BrandKitTokens; mode: 'light' | 'dark' }) {
  return (
    <div className="mt-4 flex flex-wrap items-end gap-6 border-t border-border pt-4">
      <AssetBlock label="לוגו מלא" src={kit.logoSvg} className="h-14 max-w-[220px]" />
      <AssetBlock label="סמל" src={kit.logoMarkSvg} className="h-14 w-14 rounded-xl" />
      <AssetBlock label="פביקון (גודל אמיתי 32px)" src={kit.faviconSvg} className="h-8 w-8 rounded-md" />
      <AssetBlock
        label="מונוכרום"
        src={kit.logoMonoSvg}
        className="h-12 w-12"
        style={{ color: mode === 'dark' ? '#f8fafc' : '#0f172a' }}
      />
    </div>
  );
}

function AssetBlock({
  label,
  src,
  className,
  style,
}: {
  label: string;
  src: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className="text-xs text-muted-foreground">
      <p className="mb-1">{label}</p>
      <img src={src} alt="" className={cn('border border-border bg-background object-contain p-1', className)} style={style} />
    </div>
  );
}