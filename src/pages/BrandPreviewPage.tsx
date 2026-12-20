import { useMemo, useState } from 'react';
import { BrandUiShowcase } from '../components/brandPreview/BrandUiShowcase';
import { BRAND_KITS, brandKitById, type BrandKitId, type BrandKitTokens } from '../components/brandPreview/brandKits';
import { cn } from '../lib/utils';

export function BrandPreviewPage() {
  const [kitId, setKitId] = useState<BrandKitId>('b');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const kit = useMemo(() => brandKitById(kitId), [kitId]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6" dir="rtl">
      <header className="space-y-2 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          סביבת Preview למודרניזציה ומיתוג —{' '}
          <strong className="text-foreground">האתר החי לא הוחלף</strong>
        </p>
        <h1 className="text-page-title">בחירת מיתוג ועיצוב מערכת</h1>
        <p className="text-meta max-w-3xl">
          שלוש חלופות ויזואליות עם לוגו, אייקון, פביקון, דשבורד, תפריט, טבלאות, טפסים, חוזים ומסך התחברות — במצב בהיר
          וכהה. בחרו חלופה להשוואה מלאה.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          {BRAND_KITS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                kitId === option.id ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background',
              )}
              onClick={() => setKitId(option.id)}
            >
              <img src={option.favicon32} alt="" className="h-7 w-7 rounded-md" />
              <span>{option.titleHe}</span>
            </button>
          ))}
        </div>
        <BrandAssetRow kit={kit} />
      </header>

      <BrandUiShowcase kit={kit} mode={mode} onModeChange={setMode} />
    </main>
  );
}

function BrandAssetRow({ kit }: { kit: BrandKitTokens }) {
  return (
    <div className="flex flex-wrap items-center gap-4 pt-3 text-xs text-muted-foreground">
      <img src={kit.logoSvg} alt="" className="h-16 w-16 rounded-xl border border-border bg-background p-2" />
      <img src={kit.logoPng192} alt="" className="h-16 w-16 rounded-xl" />
      <img src={kit.favicon32} alt="" className="h-10 w-10 rounded-md" />
      <span>SVG · PNG 192 · Favicon 32</span>
    </div>
  );
}