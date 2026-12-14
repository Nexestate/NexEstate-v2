import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, GripVertical, ImagePlus, Download, Play, AlertCircle, X, Building2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isVideoStudioProductEnabled } from '../../lib/productCapabilities';
import { EmptyState } from '../../components/ui/EmptyState';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { WizardStepChrome } from '../../components/ui/WizardStepChrome';
import { detectVideoExportCapabilities, formatExportContainerLabel } from '../../lib/videoStudio/browserCapabilities';
import {
  exportProjectToVideoBlob,
  exportFormatUserLabel,
  extensionForMime,
} from '../../lib/videoStudio/exportVideo';
import { buildExportTimeline, renderSlideToCanvas } from '../../lib/videoStudio/renderSlide';
import { fetchVideoStudioGalleryImages, fetchVideoStudioListings, type VideoGalleryListing } from '../../lib/videoStudio/gallery';
import { VIDEO_TEMPLATES } from '../../lib/videoStudio/templates';
import {
  deleteLocalSlideBlob,
  loadLocalSlideBlob,
  localSlideStoreKey,
  saveLocalSlideBlob,
} from '../../lib/videoStudio/localSlideStore';
import {
  clearSessionDraft,
  readSessionDraft,
  writeSessionDraft,
  type SessionDraftV2,
} from '../../lib/videoStudio/sessionDraft';
import type { PersistedSlideRef } from '../../lib/videoStudio/slideSource';
import {
  ASPECT_DIMENSIONS,
  DEFAULT_SLIDE_DURATION_MS,
  DEFAULT_TRANSITION_MS,
  type VideoAspect,
  type VideoStudioProject,
  type VideoStudioSlide,
  type VideoTemplateId,
} from '../../lib/videoStudio/types';

const STEPS = ['מקור ותמונות', 'תוכן', 'עיצוב', 'תצוגה וייצוא'] as const;
const MAX_SLIDES = 12;

function uid() {
  return crypto.randomUUID();
}

export function VideoStudioPage() {
  useSetPageHeader('סטודיו וידאו', 'סרטון שיווקי מתמונות הנכס — ייצוא מקומי בדפדפן (ללא העלאה מחדש של גלריה קיימת)');
  const enabled = isVideoStudioProductEnabled();
  const { user } = useAuth();
  const caps = useMemo(() => detectVideoExportCapabilities(), []);
  const exportLabel = useMemo(() => exportFormatUserLabel(), []);
  const [step, setStep] = useState(0);
  const [aspect, setAspect] = useState<VideoAspect>('9:16');
  const [template, setTemplate] = useState<VideoTemplateId>('residential');
  const [slides, setSlides] = useState<VideoStudioSlide[]>([]);
  const [listings, setListings] = useState<VideoGalleryListing[]>([]);
  const [listingId, setListingId] = useState<string | null>(null);
  const [galleryUrls, setGalleryUrls] = useState<{ id: string; url: string }[]>([]);
  const [selectedGallery, setSelectedGallery] = useState<Set<string>>(new Set());
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [title, setTitle] = useState('נכס למכירה');
  const [description, setDescription] = useState('');
  const [priceLabel, setPriceLabel] = useState('₪ —');
  const [locationLabel, setLocationLabel] = useState('ישראל');
  const [factsLine, setFactsLine] = useState('');
  const [contactLine, setContactLine] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [transitionMs, setTransitionMs] = useState(DEFAULT_TRANSITION_MS);
  const [pendingSlideRefs, setPendingSlideRefs] = useState<PersistedSlideRef[] | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewFrame, setPreviewFrame] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [draftReady, setDraftReady] = useState(false);

  useEffect(() => {
    if (!enabled || draftReady || !user?.id) return;
    const snap = readSessionDraft();
    if (snap && snap.ownerUserId !== user.id) {
      clearSessionDraft();
      setDraftReady(true);
      return;
    }
    if (snap) {
      setAspect(snap.aspect);
      setTemplate(snap.template);
      setTitle(snap.title);
      setDescription(snap.description);
      setPriceLabel(snap.priceLabel);
      setLocationLabel(snap.locationLabel);
      setFactsLine(snap.factsLine);
      setContactLine(snap.contactLine);
      setLogoUrl(snap.logoUrl);
      setTransitionMs(snap.transitionMs ?? DEFAULT_TRANSITION_MS);
      if (snap.listingId) setListingId(snap.listingId);
      if (snap.slideRefs.length > 0) setPendingSlideRefs(snap.slideRefs);
    }
    setDraftReady(true);
  }, [enabled, draftReady, user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const snap = readSessionDraft();
    if (snap && snap.ownerUserId !== user.id) {
      clearSessionDraft();
      setPendingSlideRefs(null);
      setSlides([]);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!draftReady || contactLine.trim()) return;
    const phone = user?.phone?.trim() || '';
    setContactLine(phone ? phone : 'יצירת קשר באתר');
  }, [user?.phone, draftReady, contactLine]);

  useEffect(() => {
    if (!user?.id || !enabled) return;
    void fetchVideoStudioListings(user.id).then(setListings).catch(() => setListings([]));
  }, [user?.id, enabled]);

  const content = useMemo(
    () => ({
      title,
      description,
      priceLabel,
      locationLabel,
      factsLine,
      brokerName: user?.full_name?.trim() || 'מתווך',
      brokerPhone: user?.phone?.trim() || '',
      brokerLogoUrl: logoUrl,
      contactLine: contactLine || user?.phone || '',
    }),
    [title, description, priceLabel, locationLabel, factsLine, user, logoUrl, contactLine],
  );

  const project: VideoStudioProject = useMemo(
    () => ({
      aspect,
      template,
      slides,
      content,
      transitionMs,
    }),
    [aspect, template, slides, content, transitionMs],
  );

  const persistDraft = useCallback(() => {
    if (!user?.id) return;
    const existing = readSessionDraft();
    if (existing && existing.ownerUserId !== user.id) {
      clearSessionDraft();
      return;
    }
    const slideRefs: PersistedSlideRef[] = slides
      .filter((s): s is VideoStudioSlide & { source: NonNullable<VideoStudioSlide['source']> } => Boolean(s.source))
      .map((s) => ({ id: s.id, durationMs: s.durationMs, source: s.source }));
    const draft: SessionDraftV2 = {
      version: 2,
      ownerUserId: user.id,
      aspect,
      template,
      title,
      description,
      priceLabel,
      locationLabel,
      factsLine,
      contactLine,
      logoUrl,
      listingId,
      transitionMs,
      slideRefs,
    };
    writeSessionDraft(draft);
  }, [
    user?.id,
    aspect,
    template,
    title,
    description,
    priceLabel,
    locationLabel,
    factsLine,
    contactLine,
    logoUrl,
    listingId,
    transitionMs,
    slides,
  ]);

  useEffect(() => {
    if (!draftReady) return;
    persistDraft();
  }, [persistDraft, draftReady]);

  const galleryRestoreStarted = useRef(false);

  useEffect(() => {
    if (!draftReady || !listingId || listings.length === 0) return;
    if (galleryRestoreStarted.current) return;
    if (galleryUrls.length > 0) return;
    const restoring = Boolean(pendingSlideRefs?.some((r) => r.source.kind === 'gallery'));
    galleryRestoreStarted.current = true;
    void loadListingGallery(listingId, { applyListingMeta: !restoring });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate gallery after draft restore
  }, [draftReady, listingId, listings.length, galleryUrls.length, pendingSlideRefs]);

  useEffect(() => {
    galleryRestoreStarted.current = false;
  }, [listingId]);

  useEffect(() => {
    if (!draftReady || !user?.id || !pendingSlideRefs?.length) return;
    const needsGallery = pendingSlideRefs.some((r) => r.source.kind === 'gallery');
    if (needsGallery && listingId && (galleryUrls.length === 0 || loadingGallery)) return;

    let cancelled = false;
    void (async () => {
      const rebuilt: VideoStudioSlide[] = [];
      let missing = 0;
      for (const ref of pendingSlideRefs) {
        if (ref.source.kind === 'gallery') {
          const imageId = ref.source.marketingImageId;
          const g = galleryUrls.find((x) => x.id === imageId);
          if (!g) {
            missing += 1;
            continue;
          }
          rebuilt.push({
            id: ref.id,
            imageUrl: g.url,
            durationMs: ref.durationMs,
            source: ref.source,
          });
        } else {
          const blob = await loadLocalSlideBlob(ref.source.storeKey);
          if (!blob) {
            missing += 1;
            continue;
          }
          rebuilt.push({
            id: ref.id,
            imageUrl: URL.createObjectURL(blob),
            durationMs: ref.durationMs,
            source: ref.source,
          });
        }
      }
      if (cancelled) {
        rebuilt.forEach((s) => {
          if (s.imageUrl.startsWith('blob:')) URL.revokeObjectURL(s.imageUrl);
        });
        return;
      }
      if (missing > 0) {
        setError((prev) =>
          prev ?? `חלק מהשקפים לא נטענו (${missing}) — ייתכן שהתמונה הוסרה מהמודעה או שלא נשמרה מקומית.`,
        );
      }
      setSlides(rebuilt);
      setPendingSlideRefs(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [draftReady, user?.id, pendingSlideRefs, galleryUrls, listingId, loadingGallery]);

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (slides.length > 0 && !exporting) e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [slides.length, exporting]);

  const onPickImages = useCallback(
    (files: FileList | null) => {
      if (!files?.length || !user?.id) return;
      void (async () => {
        const next: VideoStudioSlide[] = [];
        for (const file of Array.from(files)) {
          if (!file.type.startsWith('image/')) continue;
          if (slides.length + next.length >= MAX_SLIDES) break;
          const slideId = uid();
          const storeKey = localSlideStoreKey(user.id, slideId);
          try {
            await saveLocalSlideBlob(storeKey, file);
          } catch {
            setError('לא ניתן לשמור תמונה מקומית לשחזור — ייצוא בסשן הנוכחי עדיין אפשרי');
          }
          const url = URL.createObjectURL(file);
          next.push({
            id: slideId,
            imageUrl: url,
            durationMs: DEFAULT_SLIDE_DURATION_MS,
            source: { kind: 'local', storeKey },
          });
        }
        if (next.length) setSlides((s) => [...s, ...next]);
      })();
    },
    [slides.length, user?.id],
  );

  const removeSlide = useCallback(
    (id: string) => {
      setSlides((list) => {
        const sl = list.find((x) => x.id === id);
        if (sl?.imageUrl.startsWith('blob:')) URL.revokeObjectURL(sl.imageUrl);
        if (sl?.source?.kind === 'local') void deleteLocalSlideBlob(sl.source.storeKey);
        return list.filter((x) => x.id !== id);
      });
    },
    [],
  );

  const loadListingGallery = async (id: string, opts?: { applyListingMeta?: boolean }) => {
    setLoadingGallery(true);
    setError(null);
    try {
      const images = await fetchVideoStudioGalleryImages(id);
      setGalleryUrls(images.map((i) => ({ id: i.id, url: i.previewUrl })));
      setSelectedGallery(new Set());
      const listing = listings.find((l) => l.id === id);
      if (listing && opts?.applyListingMeta !== false) {
        setTitle(listing.title);
        setLocationLabel(listing.city ?? locationLabel);
        if (listing.askingPrice != null) setPriceLabel(`₪ ${listing.askingPrice.toLocaleString('he-IL')}`);
      }
    } catch {
      setError('לא ניתן לטעון תמונות מהמודעה — בדקו הרשאות');
      setGalleryUrls([]);
    } finally {
      setLoadingGallery(false);
    }
  };

  const applyGallerySelection = () => {
    const picked = galleryUrls.filter((g) => selectedGallery.has(g.id));
    if (!picked.length) return;
    setSlides((s) => {
      const room = MAX_SLIDES - s.length;
      return [
        ...s,
        ...picked.slice(0, room).map((g) => ({
          id: uid(),
          imageUrl: g.url,
          durationMs: DEFAULT_SLIDE_DURATION_MS,
          source: { kind: 'gallery' as const, marketingImageId: g.id },
        })),
      ];
    });
  };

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

  const refreshPreviewFrame = useCallback(
    async (frameIndex: number) => {
      if (slides.length === 0) {
        setPreviewUrl(null);
        return;
      }
      const timeline = buildExportTimeline(project);
      const frame = timeline[frameIndex] ?? timeline[0]!;
      const canvas = document.createElement('canvas');
      try {
        await renderSlideToCanvas(
          canvas,
          project,
          Math.max(0, frame.slideIndex),
          content,
          frame.kind,
        );
        setPreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        setPreviewUrl(null);
      }
    },
    [project, slides.length, content],
  );

  useEffect(() => {
    void refreshPreviewFrame(previewFrame);
  }, [refreshPreviewFrame, previewFrame, aspect, template, slides]);

  useEffect(() => {
    if (!previewPlaying) return;
    const timeline = buildExportTimeline(project);
    const id = window.setInterval(() => {
      setPreviewFrame((f) => (f + 1) % timeline.length);
    }, 900);
    return () => clearInterval(id);
  }, [previewPlaying, project]);

  const runExport = async () => {
    setError(null);
    setExporting(true);
    setExportPct(0);
    abortRef.current = new AbortController();
    try {
      const blob = await exportProjectToVideoBlob(
        project,
        content,
        (p) => setExportPct(p.percent),
        abortRef.current.signal,
      );
      const ext = extensionForMime(caps.preferredMimeType);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexestate-video-${aspect.replace(':', 'x')}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError((e as Error).message || 'הייצוא נכשל');
      }
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const cancelExport = () => {
    abortRef.current?.abort();
    setExporting(false);
    setExportPct(0);
  };

  const dims = ASPECT_DIMENSIONS[aspect];

  if (!enabled) {
    return (
      <EmptyState
        icon={Film}
        title="סטודיו וידאו אינו פעיל"
        description="הפעילו VITE_ENABLE_VIDEO_STUDIO בסביבת הבדיקה. בפרודקשן הפיצ'ר מושבת עד אישור בעלים."
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-2 pb-24 sm:px-0">
      <Card className="border-border/80 bg-muted/20 p-3 text-xs text-muted-foreground">
        הפרויקט נשמר בדפדפן: מזהי תמונות מהמודעה (ללא כתובות חתומות), תמונות מהמחשב ב-IndexedDB (עד ~4MB לקובץ, לא מועלות לשרת). מיון ומשכי שקפים נשמרים ב-session. חשבון אחר באותו דפדפן לא רואה את הטיוטה.
      </Card>

      {!caps.supported ? (
        <Card className="flex gap-3 border-warning/40 bg-warning/5 p-4 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0 text-warning" aria-hidden />
          <p>
            ייצוא וידאו דורש MediaRecorder ו-canvas captureStream (מומלץ Chrome / Edge).{' '}
            {caps.notes.join(' ')}
          </p>
        </Card>
      ) : (
        <Card className="p-3 text-sm text-muted-foreground">
          פורמט ייצוא בדפדפן זה: <strong className="text-foreground">{exportLabel}</strong>
          {caps.preferredMimeType && !caps.preferredMimeType.includes('mp4')
            ? ' — לא MP4; הקובץ יורד כ־WebM.'
            : null}
        </Card>
      )}

      <WizardStepChrome
        stepIndex={step}
        steps={[...STEPS]}
        onBack={() => setStep((s) => Math.max(0, s - 1))}
        onNext={() => (step < STEPS.length - 1 ? setStep((s) => s + 1) : void runExport())}
        nextLabel={step === STEPS.length - 1 ? (exporting ? `מייצא ${exportPct}%` : `ייצוא ${formatExportContainerLabel(caps.preferredMimeType)}`) : 'המשך'}
        nextDisabled={exporting || (step === 0 && slides.length === 0) || (step === STEPS.length - 1 && !caps.supported)}
        backDisabled={exporting}
      >
        {step === 0 && (
          <div className="space-y-4">
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              id="vs-extra-images"
              onChange={(e) => onPickImages(e.target.files)}
            />
            {listings.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Building2 className="h-4 w-4" aria-hidden />
                  בחירת מודעת שיווק (גלריה קיימת)
                </p>
                <select
                  className="h-11 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm"
                  value={listingId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    setListingId(id);
                    if (id) void loadListingGallery(id, { applyListingMeta: true });
                  }}
                >
                  <option value="">— בחרו מודעה —</option>
                  {listings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title} ({l.listingType === 'rent' ? 'השכרה' : 'מכירה'})
                    </option>
                  ))}
                </select>
                {loadingGallery ? <p className="text-xs text-muted-foreground">טוען תמונות…</p> : null}
                {galleryUrls.length > 0 ? (
                  <span className="block space-y-2">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {galleryUrls.map((g) => {
                        const on = selectedGallery.has(g.id);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            className={`relative overflow-hidden rounded-lg border-2 ${on ? 'border-primary' : 'border-transparent'}`}
                            onClick={() =>
                              setSelectedGallery((prev) => {
                                const next = new Set(prev);
                                if (next.has(g.id)) next.delete(g.id);
                                else next.add(g.id);
                                return next;
                              })
                            }
                          >
                            <img src={g.url} alt="" className="aspect-video w-full object-cover" />
                          </button>
                        );
                      })}
                    </div>
                    <Button type="button" size="sm" onClick={applyGallerySelection} disabled={selectedGallery.size === 0}>
                      הוספת {selectedGallery.size} תמונות לרצף
                    </Button>
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">אין מודעות שיווק — ניתן להוסיף תמונות מהמחשב בלבד.</p>
            )}

            <label
              htmlFor="vs-extra-images"
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-6 hover:bg-muted/50"
            >
              <ImagePlus className="h-8 w-8 text-primary" aria-hidden />
              <span className="text-sm font-medium">תמונות נוספות מהמחשב (אופציונלי)</span>
            </label>

            <ul className="space-y-2">
              {slides.map((sl, i) => (
                <li key={sl.id} className="flex items-center gap-3 rounded-lg border border-border bg-card p-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <img src={sl.imageUrl} alt="" className="h-14 w-20 rounded-md object-cover" />
                  <span className="flex-1 text-sm">שקף {i + 1}</span>
                  <input
                    type="range"
                    min={1500}
                    max={6000}
                    step={100}
                    value={sl.durationMs}
                    onChange={(e) =>
                      setSlides((list) =>
                        list.map((x) => (x.id === sl.id ? { ...x, durationMs: Number(e.target.value) } : x)),
                      )
                    }
                    className="w-24"
                    aria-label={`משך שקף ${i + 1}`}
                  />
                  <div className="flex gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveSlide(sl.id, -1)} aria-label="העלה">
                      ↑
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveSlide(sl.id, 1)} aria-label="הורד">
                      ↓
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeSlide(sl.id)}
                      aria-label="הסר"
                    >
                      <X className="h-4 w-4" />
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
            <Input
              label="עובדות (חדרים, שטח…)"
              value={factsLine}
              onChange={(e) => setFactsLine(e.target.value)}
              className="sm:col-span-2"
            />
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
            <div className="grid gap-2 sm:grid-cols-2">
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
              ממד ייצוא: {dims.width}×{dims.height}px · מעברים {DEFAULT_TRANSITION_MS}ms · פתיחה/סיום אוטומטיים
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="תצוגה מקדימה של הרצף"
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
                  {slides.length} תמונות + פתיחה/סיום · {aspect} · {exportLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-2"
                    onClick={() => {
                      setPreviewPlaying((p) => !p);
                      if (previewPlaying) setPreviewFrame(0);
                    }}
                  >
                    <Play className="h-4 w-4" aria-hidden />
                    {previewPlaying ? 'עצירת תצוגה' : 'תצוגת רצף'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => void refreshPreviewFrame(previewFrame)}>
                    רענון שקף
                  </Button>
                </div>
                <Button type="button" className="gap-2" disabled={exporting || !caps.supported} onClick={() => void runExport()}>
                  <Download className="h-4 w-4" aria-hidden />
                  הורדת וידאו
                </Button>
                {exporting ? (
                  <Button type="button" variant="destructive" size="sm" onClick={cancelExport}>
                    ביטול ייצוא
                  </Button>
                ) : null}
                {error ? <p className="text-destructive">{error}</p> : null}
              </div>
            </div>
          </div>
        )}
      </WizardStepChrome>
    </div>
  );
}