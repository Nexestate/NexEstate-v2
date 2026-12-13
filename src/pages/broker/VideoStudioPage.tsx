import { useCallback, useEffect, useMemo, useState } from 'react';
import { Film, GripVertical, ImagePlus, Download, Play, AlertCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isVideoStudioProductEnabled } from '../../lib/productCapabilities';
import { EmptyState } from '../../components/ui/EmptyState';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { WizardStepChrome } from '../../components/ui/WizardStepChrome';
import { detectVideoExportCapabilities } from '../../lib/videoStudio/browserCapabilities';
import { exportProjectToVideoBlob, extensionForMime } from '../../lib/videoStudio/exportVideo';
import { renderSlideToCanvas } from '../../lib/videoStudio/renderSlide';
import { VIDEO_TEMPLATES } from '../../lib/videoStudio/templates';
import {
  ASPECT_DIMENSIONS,
  DEFAULT_SLIDE_DURATION_MS,
  DEFAULT_TRANSITION_MS,
  type VideoAspect,
  type VideoStudioProject,
  type VideoStudioSlide,
  type VideoTemplateId,
} from '../../lib/videoStudio/types';

const STEPS = ['תמונות', 'תוכן', 'עיצוב', 'תצוגה וייצוא'] as const;

function uid() {
  return crypto.randomUUID();
}

export function VideoStudioPage() {
  useSetPageHeader('סטודיו וידאו', 'יצירת סרטון שיווקי מתמונות הנכס — ייצוא מקומי בדפדפן');
  const enabled = isVideoStudioProductEnabled();
  const { user } = useAuth();
  const caps = useMemo(() => detectVideoExportCapabilities(), []);
  const [step, setStep] = useState(0);
  const [aspect, setAspect] = useState<VideoAspect>('9:16');
  const [template, setTemplate] = useState<VideoTemplateId>('classic');
  const [slides, setSlides] = useState<VideoStudioSlide[]>([]);
  const [title, setTitle] = useState('נכס למכירה');
  const [description, setDescription] = useState('');
  const [priceLabel, setPriceLabel] = useState('₪ —');
  const [locationLabel, setLocationLabel] = useState('ישראל');
  const [contactLine, setContactLine] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const phone = user?.phone?.trim() || '';
    setContactLine(phone ? `${phone}` : 'יצירת קשר באתר');
  }, [user?.phone]);

  const content = useMemo(
    () => ({
      title,
      description,
      priceLabel,
      locationLabel,
      brokerName: user?.full_name?.trim() || 'מתווך',
      brokerPhone: user?.phone?.trim() || '',
      brokerLogoUrl: logoUrl,
      contactLine: contactLine || user?.phone || '',
    }),
    [title, description, priceLabel, locationLabel, user, logoUrl, contactLine],
  );

  const project: VideoStudioProject = useMemo(
    () => ({
      aspect,
      template,
      slides,
      content,
      transitionMs: DEFAULT_TRANSITION_MS,
    }),
    [aspect, template, slides, content],
  );

  const onPickImages = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    const next: VideoStudioSlide[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(file);
      next.push({ id: uid(), imageUrl: url, durationMs: DEFAULT_SLIDE_DURATION_MS });
    }
    setSlides((s) => [...s, ...next]);
  }, []);

  const moveSlide = (id: string, dir: -1 | 1) => {
    setSlides((list) => {
      const i = list.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const copy = [...list];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  };

  const refreshPreview = useCallback(async () => {
    if (slides.length === 0) {
      setPreviewUrl(null);
      return;
    }
    const canvas = document.createElement('canvas');
    try {
      await renderSlideToCanvas(canvas, project, 0, content);
      setPreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
    } catch {
      setPreviewUrl(null);
    }
  }, [project, slides.length]);

  useEffect(() => {
    void refreshPreview();
  }, [refreshPreview]);

  const runExport = async () => {
    setError(null);
    setExporting(true);
    setExportPct(0);
    try {
      const blob = await exportProjectToVideoBlob(project, content, (p) => setExportPct(p.percent));
      const ext = extensionForMime(caps.preferredMimeType);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexestate-video-${aspect.replace(':', 'x')}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      const vid = document.createElement('video');
      vid.src = URL.createObjectURL(blob);
      vid.muted = true;
      await vid.play().catch(() => undefined);
    } catch (e) {
      setError((e as Error).message || 'הייצוא נכשל');
    } finally {
      setExporting(false);
    }
  };

  const dims = ASPECT_DIMENSIONS[aspect];

  if (!enabled) {
    return (
      <EmptyState
        icon={Film}
        title="סטודיו וידאו אינו פעיל"
        description="הפעילו VITE_ENABLE_VIDEO_STUDIO בסביבת הבדיקה או במצב דמו."
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-2 pb-24 sm:px-0">
      {!caps.supported ? (
        <Card className="flex gap-3 border-warning/40 bg-warning/5 p-4 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0 text-warning" aria-hidden />
          <p>
            ייצוא וידאו דורש דפדפן עם MediaRecorder ו-canvas captureStream (מומלץ Chrome / Edge).{' '}
            {caps.notes.join(' ')}
          </p>
        </Card>
      ) : null}

      <WizardStepChrome
        stepIndex={step}
        steps={[...STEPS]}
        onBack={() => setStep((s) => Math.max(0, s - 1))}
        onNext={() => (step < STEPS.length - 1 ? setStep((s) => s + 1) : void runExport())}
        nextLabel={step === STEPS.length - 1 ? (exporting ? `מייצא ${exportPct}%` : 'ייצוא וידאו') : 'המשך'}
        nextDisabled={exporting || (step === 0 && slides.length === 0) || (step === STEPS.length - 1 && !caps.supported)}
        backDisabled={exporting}
      >
        {step === 0 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">בחרו תמונות מהמחשב (עד 12). סדר ההצגה = סדר הסליידים.</p>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-8 hover:bg-muted/50">
              <ImagePlus className="h-8 w-8 text-primary" aria-hidden />
              <span className="text-sm font-medium">הוספת תמונות</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => onPickImages(e.target.files)}
              />
            </label>
            <ul className="space-y-2">
              {slides.map((sl, i) => (
                <li key={sl.id} className="flex items-center gap-3 rounded-lg border border-border bg-card p-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <img src={sl.imageUrl} alt="" className="h-14 w-20 rounded-md object-cover" />
                  <span className="flex-1 text-sm">שקף {i + 1}</span>
                  <div className="flex gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveSlide(sl.id, -1)} aria-label="העלה">
                      ↑
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveSlide(sl.id, 1)} aria-label="הורד">
                      ↓
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="כותרת" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2" />
            <Input label="מחיר (טקסט)" value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} />
            <Input label="מיקום" value={locationLabel} onChange={(e) => setLocationLabel(e.target.value)} />
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-sm font-medium">תיאור קצר</label>
              <textarea
                className="min-h-24 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Input label="שורת קשר" value={contactLine} onChange={(e) => setContactLine(e.target.value)} />
            <Input
              label="קישור ללוגו (אופציונלי)"
              value={logoUrl ?? ''}
              onChange={(e) => setLogoUrl(e.target.value.trim() || null)}
              className="sm:col-span-2"
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className="text-sm font-medium">יחס תצוגה</p>
            <div className="flex flex-wrap gap-2">
              {(['9:16', '1:1', '16:9'] as VideoAspect[]).map((a) => (
                <Button key={a} type="button" variant={aspect === a ? 'default' : 'outline'} onClick={() => setAspect(a)}>
                  {a}
                </Button>
              ))}
            </div>
            <p className="text-sm font-medium">תבנית</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {VIDEO_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplate(t.id)}
                  className={`rounded-xl border p-3 text-right text-sm ${template === t.id ? 'border-primary ring-2 ring-primary/30' : 'border-border'}`}
                  style={{ background: t.background, color: t.titleColor }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              ממד ייצוא: {dims.width}×{dims.height}px · מעברים {DEFAULT_TRANSITION_MS}ms בין שקפים
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="תצוגה מקדימה של שקף ראשון"
                  className="max-h-80 w-auto rounded-xl border border-border shadow-lg"
                  style={{ aspectRatio: `${dims.width}/${dims.height}` }}
                />
              ) : (
                <div className="flex h-48 w-full items-center justify-center rounded-xl border border-dashed border-border text-muted-foreground">
                  אין תצוגה מקדימה
                </div>
              )}
              <div className="flex-1 space-y-2 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <Film className="h-4 w-4" aria-hidden />
                  {slides.length} שקפים · {aspect}
                </p>
                <Button type="button" variant="outline" className="gap-2" onClick={() => void refreshPreview()}>
                  <Play className="h-4 w-4" aria-hidden />
                  רענון תצוגה
                </Button>
                <Button type="button" className="gap-2" disabled={exporting || !caps.supported} onClick={() => void runExport()}>
                  <Download className="h-4 w-4" aria-hidden />
                  הורדת וידאו
                </Button>
                {error ? <p className="text-destructive">{error}</p> : null}
              </div>
            </div>
          </div>
        )}
      </WizardStepChrome>
    </div>
  );
}