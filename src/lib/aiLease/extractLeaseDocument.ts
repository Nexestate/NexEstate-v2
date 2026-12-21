import { inferUploadDocumentKind } from './documentKind';
import {
  measurablePercent,
  stageLabelHe,
  type LeaseExtractProgress,
} from './extractProgress';
import { localTesseractWorkerOptions, verifyLocalOcrAssets } from './ocrLocalAssets';
import { preprocessCanvasForOcr, rotateCanvas } from './ocrPreprocess';
import { pageTextLooksWeak } from './pdfTextQuality';
import {
  getCachedOcrPageText,
  ocrPageCacheKey,
  setCachedOcrPageText,
} from './ocrSessionCache';
import { layoutPdfPageText, looksLikeFloorPlanPage, type PdfTextItemLike } from './pdfTextLayout';

export type LocalExtractResult = {
  text: string;
  pageCount: number;
  method: 'pdf-text' | 'docx' | 'ocr' | 'plain' | 'json';
  methodHe: string;
  timingsMs?: Record<string, number>;
};

export type ExtractLeaseOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: LeaseExtractProgress) => void;
  enhanced?: boolean;
  /** SHA-256 content hash — enables per-page OCR session cache. */
  contentHash?: string;
  /** Real new read: ignore cached page text and start a fresh OCR worker. */
  bypassCache?: boolean;
  /** Filled with per-page OCR durations (`ocr_page_N`). */
  pageTimingsMs?: Record<string, number>;
  /** OCR only these 1-based pages; the result text contains only their blocks. */
  onlyPages?: number[];
};

const MIN_PDF_TEXT = 40;
const MAX_OCR_PAGES = 16;
const TARGET_RENDER_WIDTH = 1800;
const ENHANCED_RENDER_WIDTH = 2200;
const OPEN_TIMEOUT_MS = 30_000;
const PAGE_RENDER_TIMEOUT_MS = 25_000;
const PAGE_OCR_TIMEOUT_MS = 90_000;
const ASSET_TIMEOUT_MS = 25_000;
const WORKER_TIMEOUT_MS = 30_000;

type OcrWorker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;
let sharedOcrWorker: OcrWorker | null = null;
let sharedOcrWorkerInit: Promise<OcrWorker> | null = null;

async function acquireOcrWorker(signal?: AbortSignal) {
  throwIfAborted(signal);
  if (sharedOcrWorker) return sharedOcrWorker;
  if (!sharedOcrWorkerInit) {
    sharedOcrWorkerInit = (async () => {
      const { createWorker } = await import('tesseract.js');
      const worker = await withTimeout(
        createWorker('heb+eng', 1, localTesseractWorkerOptions()),
        WORKER_TIMEOUT_MS,
        'רכיב קריאת הסריקה לא עלה בזמן. אפשר לנסות שוב בלי לאבד את הקובץ.',
        signal,
      );
      sharedOcrWorker = worker;
      return worker;
    })();
  }
  return sharedOcrWorkerInit;
}

/** Drop the shared worker so the next read starts from a clean engine state. */
export async function resetSharedOcrWorker(): Promise<void> {
  const pending = sharedOcrWorkerInit;
  sharedOcrWorker = null;
  sharedOcrWorkerInit = null;
  const worker = await pending?.catch(() => null);
  await worker?.terminate().catch(() => undefined);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('הקריאה בוטלה.', 'AbortError');
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string, signal?: AbortSignal): Promise<T> {
  throwIfAborted(signal);
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('הקריאה בוטלה.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function emit(
  onProgress: ExtractLeaseOptions['onProgress'],
  stage: LeaseExtractProgress['stage'],
  patch: Partial<LeaseExtractProgress> = {},
): void {
  onProgress?.({
    stage,
    stageHe: stageLabelHe(stage),
    page: patch.page ?? null,
    pageCount: patch.pageCount ?? null,
    pagesDone: patch.pagesDone ?? 0,
    pagesTotal: patch.pagesTotal ?? patch.pageCount ?? null,
    percent: patch.percent ?? null,
  });
}

async function loadPdf(file: File, signal?: AbortSignal) {
  const { isNodePdfRuntime, resolvePdfWorkerSrc } = await import('./pdfWorker');
  const pdfjs = isNodePdfRuntime()
    ? await import('pdfjs-dist/legacy/build/pdf.mjs')
    : await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = resolvePdfWorkerSrc();
  const data = new Uint8Array(await file.arrayBuffer());
  return withTimeout(
    pdfjs.getDocument({ data }).promise,
    OPEN_TIMEOUT_MS,
    'פתיחת קובץ ה־PDF נמשכה יותר מדי זמן. אפשר לנסות שוב בלי לאבד את הקובץ.',
    signal,
  );
}

export async function inspectLeasePdfPageCount(file: File): Promise<number | null> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') return null;
  try {
    const doc = await loadPdf(file);
    const count = doc.numPages;
    await doc.destroy();
    return count;
  } catch {
    return null;
  }
}

async function extractPdfPages(
  file: File,
  options: ExtractLeaseOptions,
): Promise<{ pages: string[]; pageCount: number; scanPages: number[]; doc: Awaited<ReturnType<typeof loadPdf>> }> {
  const doc = await loadPdf(file, options.signal);
  const pages: string[] = [];
  const scanPages: number[] = [];
  emit(options.onProgress, 'text', { pageCount: doc.numPages, pagesTotal: doc.numPages, pagesDone: 0, percent: 0 });
  for (let i = 1; i <= doc.numPages; i += 1) {
    throwIfAborted(options.signal);
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items = content.items as PdfTextItemLike[];
    const laidOut = layoutPdfPageText(items, true);
    if (looksLikeFloorPlanPage(laidOut, items.length)) {
      pages.push(`--- עמוד ${i} ---\n[עמוד תשריט או שרטוט — לא הוזן כטקסט חוזה]`);
    } else {
      const compact = laidOut.replace(/\s+/g, '');
      if (compact.length < MIN_PDF_TEXT || pageTextLooksWeak(laidOut)) scanPages.push(i);
      pages.push(`--- עמוד ${i} ---\n${laidOut}`);
    }
    emit(options.onProgress, 'text', {
      page: i,
      pageCount: doc.numPages,
      pagesDone: i,
      pagesTotal: doc.numPages,
      percent: measurablePercent(i, doc.numPages, 5, 25),
    });
    await yieldToUi();
  }
  return { pages, pageCount: doc.numPages, scanPages, doc };
}

async function renderPdfPage(
  doc: Awaited<ReturnType<typeof loadPdf>>,
  pageNumber: number,
  signal?: AbortSignal,
  enhanced = false,
): Promise<HTMLCanvasElement | null> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const targetWidth = enhanced ? ENHANCED_RENDER_WIDTH : TARGET_RENDER_WIDTH;
  const scale = Math.min(enhanced ? 3 : 2, Math.max(1, targetWidth / Math.max(1, base.width)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await withTimeout(
    page.render({ canvasContext: ctx, viewport }).promise,
    PAGE_RENDER_TIMEOUT_MS,
    `הכנת עמוד ${pageNumber} לקריאה נמשכה יותר מדי זמן.`,
    signal,
  );
  return preprocessCanvasForOcr(canvas, enhanced);
}

async function fileToCanvas(file: File, enhanced = false): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('לא ניתן לקרוא את התמונה במחשב זה.');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return preprocessCanvasForOcr(canvas, enhanced);
}

async function ocrSources(
  sources: Array<{ page: number; source: HTMLCanvasElement }>,
  options: ExtractLeaseOptions,
  pageCount: number,
): Promise<string> {
  emit(options.onProgress, 'assets', { pageCount, pagesTotal: sources.length, pagesDone: 0, percent: null });
  await withTimeout(
    verifyLocalOcrAssets(),
    ASSET_TIMEOUT_MS,
    'הכנת המסמך לסריקה נמשכה יותר מדי זמן. אפשר לנסות שוב.',
    options.signal,
  );
  if (options.bypassCache) await resetSharedOcrWorker();
  let worker = await acquireOcrWorker(options.signal);
  const renderWidth = options.enhanced ? ENHANCED_RENDER_WIDTH : TARGET_RENDER_WIDTH;
  const parts: string[] = [];
  for (let idx = 0; idx < sources.length; idx += 1) {
    const pageStarted = Date.now();
    const row = sources[idx]!;
    throwIfAborted(options.signal);
    emit(options.onProgress, 'ocr', {
      page: row.page,
      pageCount,
      pagesDone: idx,
      pagesTotal: sources.length,
      percent: measurablePercent(idx, sources.length, 35, 60),
    });
    let pageText = '';
    const cacheKey =
      options.contentHash &&
      ocrPageCacheKey({
        contentHash: options.contentHash,
        enhanced: Boolean(options.enhanced),
        page: row.page,
        renderWidth,
      });
    if (cacheKey && !options.bypassCache) {
      const hit = getCachedOcrPageText(cacheKey);
      if (hit) {
        pageText = hit;
        parts.push(`--- עמוד ${row.page} ---\n${pageText}`);
        emit(options.onProgress, 'ocr', {
          page: row.page,
          pageCount,
          pagesDone: idx + 1,
          pagesTotal: sources.length,
          percent: measurablePercent(idx + 1, sources.length, 35, 60),
        });
        await yieldToUi();
        continue;
      }
    }
    try {
      let best = await withTimeout(
        worker!.recognize(row.source),
        PAGE_OCR_TIMEOUT_MS,
        `קריאת עמוד ${row.page} נמשכה יותר מדי זמן.`,
        options.signal,
      );
      const compact = (best.data.text ?? '').replace(/\s+/g, '');
      const lowConf = (best.data.confidence ?? 100) < (options.enhanced ? 55 : 40);
      if (lowConf && compact.length >= 30 && compact.length < 120) {
        for (const degrees of [90, 270]) {
          throwIfAborted(options.signal);
          try {
            const rotated = await withTimeout(
              worker!.recognize(rotateCanvas(row.source, degrees)),
              PAGE_OCR_TIMEOUT_MS,
              `קריאת עמוד ${row.page} נמשכה יותר מדי זמן.`,
              options.signal,
            );
            if ((rotated.data.confidence ?? 0) > (best.data.confidence ?? 0) + 10) {
              best = rotated;
            }
          } catch {
            /* rotation attempt failed */
          }
        }
      }
      pageText = best.data.text.trim();
      if (cacheKey && pageText && !pageTextLooksWeak(pageText)) setCachedOcrPageText(cacheKey, pageText);
    } catch (error) {
      // A timed-out or cancelled recognize keeps running inside the worker; reusing it would queue
      // every later page (and the next scan) behind the abandoned job.
      await resetSharedOcrWorker();
      if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) throw error;
      worker = await acquireOcrWorker(options.signal);
      pageText = '[קריאת עמוד זה לא הושלמה — ניתן לנסות סריקה משופרת או לתקן ידנית]';
    }
    if (options.pageTimingsMs) options.pageTimingsMs[`ocr_page_${row.page}`] = Date.now() - pageStarted;
    parts.push(`--- עמוד ${row.page} ---\n${pageText}`);
    emit(options.onProgress, 'ocr', {
      page: row.page,
      pageCount,
      pagesDone: idx + 1,
      pagesTotal: sources.length,
      percent: measurablePercent(idx + 1, sources.length, 35, 60),
    });
    await yieldToUi();
  }
  return parts.join('\n\n');
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value ?? '';
}

function isImageFile(name: string): boolean {
  return /\.(png|jpe?g|webp)$/i.test(name);
}

function mergeOcrIntoPages(pages: string[], ocrText: string): string {
  const ocrPages = ocrText.split(/(?=--- עמוד \d+ ---)/).filter((block) => block.trim());
  const byPage = new Map<number, string>();
  for (const block of ocrPages) {
    const match = block.match(/--- עמוד (\d+) ---/);
    if (match) byPage.set(Number(match[1]), block.trim());
  }
  return pages
    .map((page, idx) => {
      const pageNum = idx + 1;
      return byPage.get(pageNum) ?? page;
    })
    .join('\n\n');
}

export async function extractLeaseDocumentLocally(
  file: File,
  options: ExtractLeaseOptions = {},
): Promise<LocalExtractResult> {
  const started = Date.now();
  const timingsMs: Record<string, number> = {};
  const mark = (name: string, from: number) => {
    timingsMs[name] = Date.now() - from;
  };
  const kind = inferUploadDocumentKind(file.name);
  const lower = file.name.toLowerCase();
  throwIfAborted(options.signal);

  if (lower.endsWith('.txt')) {
    const text = await file.text();
    return { text, pageCount: 1, method: 'plain', methodHe: 'קריאת מסמך מקומית', timingsMs };
  }

  if (lower.endsWith('.docx') || kind === 'docx') {
    const text = await extractDocx(file);
    if (!text.trim()) throw new Error('לא נמצא טקסט בקובץ.');
    return { text, pageCount: 1, method: 'docx', methodHe: 'קריאת מסמך מקומית', timingsMs };
  }

  if (isImageFile(file.name) || kind === 'scan') {
    try {
      const t0 = Date.now();
      emit(options.onProgress, 'render', { page: 1, pageCount: 1, pagesDone: 0, pagesTotal: 1, percent: null });
      const sources = isImageFile(file.name)
        ? [{ page: 1, source: await fileToCanvas(file, Boolean(options.enhanced)) }]
        : await (async () => {
            const doc = await loadPdf(file, options.signal);
            const pages = options.onlyPages?.length
              ? options.onlyPages.filter((p) => p >= 1 && p <= doc.numPages)
              : Array.from({ length: Math.min(doc.numPages, MAX_OCR_PAGES) }, (_, i) => i + 1);
            const rows: Array<{ page: number; source: HTMLCanvasElement }> = [];
            for (let idx = 0; idx < pages.length; idx += 1) {
              const pageNumber = pages[idx]!;
              emit(options.onProgress, 'render', {
                page: pageNumber,
                pageCount: doc.numPages,
                pagesDone: idx,
                pagesTotal: pages.length,
                percent: measurablePercent(idx, pages.length, 10, 20),
              });
              const canvas = await renderPdfPage(doc, pageNumber, options.signal, Boolean(options.enhanced));
              if (canvas) rows.push({ page: pageNumber, source: canvas });
              await yieldToUi();
            }
            await doc.destroy();
            return rows;
          })();
      mark('render', t0);
      const t1 = Date.now();
      const text = await ocrSources(sources, { ...options, pageTimingsMs: timingsMs }, sources.length);
      mark('ocr', t1);
      if (!text.replace(/--- עמוד \d+ ---/g, '').trim()) {
        throw new Error('קריאת הסריקה לא החזירה טקסט.');
      }
      timingsMs.total = Date.now() - started;
      return {
        text,
        pageCount: text.split('--- עמוד').length - 1 || 1,
        method: 'ocr',
        methodHe: 'קריאת סריקה במכשיר (עברית ואנגלית, בלי שליחת המסמך)',
        timingsMs,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `לא ניתן לקרוא את הסריקה במחשב זה. ${detail} אפשר לנסות שוב או להמשיך ידנית. תוכן המסמך לא נשלח החוצה.`,
      );
    }
  }

  if (lower.endsWith('.pdf') || kind === 'pdf') {
    const t0 = Date.now();
    emit(options.onProgress, 'open', { percent: null });
    const pdf = await extractPdfPages(file, options);
    mark('text', t0);
    const compact = pdf.pages
      .join('')
      .replace(/--- עמוד \d+ ---/g, '')
      .replace(/\[עמוד תשריט[^\]]*\]/g, '')
      .replace(/\s+/g, '');
    const onlyPages = options.onlyPages?.filter((p) => p >= 1 && p <= pdf.pageCount) ?? [];
    if (!onlyPages.length && !options.enhanced && compact.length >= MIN_PDF_TEXT && pdf.scanPages.length === 0) {
      await pdf.doc.destroy();
      timingsMs.total = Date.now() - started;
      return {
        text: pdf.pages.join('\n\n'),
        pageCount: pdf.pageCount,
        method: 'pdf-text',
        methodHe: 'קריאת מסמך PDF',
        timingsMs,
      };
    }
    try {
      const targets = (
        onlyPages.length
          ? onlyPages
          : !options.enhanced && pdf.scanPages.length > 0
            ? pdf.scanPages
            : Array.from({ length: Math.min(pdf.pageCount, MAX_OCR_PAGES) }, (_, i) => i + 1)
      ).slice(0, MAX_OCR_PAGES);
      const sources: Array<{ page: number; source: HTMLCanvasElement }> = [];
      const t1 = Date.now();
      for (let idx = 0; idx < targets.length; idx += 1) {
        const page = targets[idx]!;
        emit(options.onProgress, 'render', {
          page,
          pageCount: pdf.pageCount,
          pagesDone: idx,
          pagesTotal: targets.length,
          percent: measurablePercent(idx, targets.length, 30, 10),
        });
        try {
          const canvas = await renderPdfPage(pdf.doc, page, options.signal, Boolean(options.enhanced));
          if (canvas) sources.push({ page, source: canvas });
        } catch {
          /* keep text layer for this page; continue with other pages */
        }
        await yieldToUi();
      }
      mark('render', t1);
      const t2 = Date.now();
      const ocrText = await ocrSources(sources, { ...options, pageTimingsMs: timingsMs }, pdf.pageCount);
      mark('ocr', t2);
      emit(options.onProgress, 'merge', {
        pageCount: pdf.pageCount,
        pagesDone: sources.length,
        pagesTotal: sources.length,
        percent: 96,
      });
      await pdf.doc.destroy();
      timingsMs.total = Date.now() - started;
      return {
        text: onlyPages.length ? ocrText : mergeOcrIntoPages(pdf.pages, ocrText),
        pageCount: pdf.pageCount,
        method: 'ocr',
        methodHe: 'קריאת מסמך סרוק במכשיר (עברית ואנגלית, בלי שליחת המסמך)',
        timingsMs,
      };
    } catch (err) {
      await pdf.doc.destroy().catch(() => undefined);
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if (compact.length >= MIN_PDF_TEXT) {
        timingsMs.total = Date.now() - started;
        return {
          text: pdf.pages.join('\n\n'),
          pageCount: pdf.pageCount,
          method: 'pdf-text',
          methodHe: 'קריאת מסמך PDF חלקית — חלק מהעמודים לא נקראו במלואם',
          timingsMs,
        };
      }
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `המסמך לא נקרא במלואו. ${detail} אפשר לנסות שוב או להמשיך ידנית. תוכן המסמך לא נשלח החוצה.`,
      );
    }
  }

  throw new Error('סוג קובץ לא נתמך. העלו PDF, Word, טקסט או תמונת סריקה.');
}
