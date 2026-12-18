import { inferUploadDocumentKind } from './documentKind';
import { localTesseractWorkerOptions, verifyLocalOcrAssets } from './ocrLocalAssets';
import { preprocessCanvasForOcr, rotateCanvas } from './ocrPreprocess';
import { layoutPdfPageText, looksLikeFloorPlanPage, type PdfTextItemLike } from './pdfTextLayout';

export type LocalExtractResult = {
  text: string;
  pageCount: number;
  method: 'pdf-text' | 'docx' | 'ocr' | 'plain' | 'json';
  methodHe: string;
};

const MIN_PDF_TEXT = 40;
const MAX_OCR_PAGES = 16;

async function loadPdf(file: File) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}

async function extractPdfPages(file: File): Promise<{ pages: string[]; pageCount: number; scanPages: number[] }> {
  const doc = await loadPdf(file);
  const pages: string[] = [];
  const scanPages: number[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items = content.items as PdfTextItemLike[];
    const laidOut = layoutPdfPageText(items, true);
    if (looksLikeFloorPlanPage(laidOut, items.length)) {
      pages.push(`--- עמוד ${i} ---\n[עמוד תשריט או שרטוט — לא הוזן כטקסט חוזה]`);
      continue;
    }
    const compact = laidOut.replace(/\s+/g, '');
    if (compact.length < MIN_PDF_TEXT) scanPages.push(i);
    pages.push(`--- עמוד ${i} ---\n${laidOut}`);
  }
  return { pages, pageCount: doc.numPages, scanPages };
}

async function renderPdfPage(file: File, pageNumber: number): Promise<HTMLCanvasElement | null> {
  const doc = await loadPdf(file);
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await page.render({ canvasContext: ctx, viewport }).promise;
  return preprocessCanvasForOcr(canvas);
}

async function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('לא ניתן לקרוא את התמונה במחשב זה.');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return preprocessCanvasForOcr(canvas);
}

async function ocrSources(sources: Array<{ page: number; source: HTMLCanvasElement }>): Promise<string> {
  await verifyLocalOcrAssets();
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('heb+eng', 1, localTesseractWorkerOptions());
  try {
    const parts: string[] = [];
    for (const row of sources) {
      let best = await worker.recognize(row.source);
      if ((best.data.confidence ?? 100) < 55) {
        for (const degrees of [90, 180, 270]) {
          const rotated = await worker.recognize(rotateCanvas(row.source, degrees));
          if ((rotated.data.confidence ?? 0) > (best.data.confidence ?? 0) + 5) {
            best = rotated;
          }
        }
      }
      parts.push(`--- עמוד ${row.page} ---\n${best.data.text.trim()}`);
    }
    return parts.join('\n\n');
  } finally {
    await worker.terminate();
  }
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

export async function extractLeaseDocumentLocally(file: File): Promise<LocalExtractResult> {
  const kind = inferUploadDocumentKind(file.name);
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.txt')) {
    const text = await file.text();
    return { text, pageCount: 1, method: 'plain', methodHe: 'קריאת מסמך מקומית' };
  }

  if (lower.endsWith('.docx') || kind === 'docx') {
    const text = await extractDocx(file);
    if (!text.trim()) throw new Error('לא נמצא טקסט בקובץ.');
    return { text, pageCount: 1, method: 'docx', methodHe: 'קריאת מסמך מקומית' };
  }

  if (isImageFile(file.name) || kind === 'scan') {
    try {
      const sources = isImageFile(file.name)
        ? [{ page: 1, source: await fileToCanvas(file) }]
        : await (async () => {
            const doc = await loadPdf(file);
            const maxPages = Math.min(doc.numPages, MAX_OCR_PAGES);
            return (
              await Promise.all(
                Array.from({ length: maxPages }, async (_, idx) => {
                  const canvas = await renderPdfPage(file, idx + 1);
                  return canvas ? { page: idx + 1, source: canvas } : null;
                }),
              )
            ).filter((row): row is { page: number; source: HTMLCanvasElement } => row != null);
          })();
      const text = await ocrSources(sources);
      if (!text.replace(/--- עמוד \d+ ---/g, '').trim()) {
        throw new Error('קריאת הסריקה לא החזירה טקסט.');
      }
      return {
        text,
        pageCount: text.split('--- עמוד').length - 1 || 1,
        method: 'ocr',
        methodHe: 'קריאת סריקה במכשיר (עברית ואנגלית, בלי שליחת המסמך)',
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `לא ניתן לקרוא את הסריקה במחשב זה. ${detail} העלו PDF דיגיטלי או קובץ Word. תוכן המסמך לא נשלח החוצה.`,
      );
    }
  }

  if (lower.endsWith('.pdf') || kind === 'pdf') {
    const pdf = await extractPdfPages(file);
    const compact = pdf.pages.join('').replace(/--- עמוד \d+ ---/g, '').replace(/\[עמוד תשריט[^\]]*\]/g, '').replace(/\s+/g, '');
    if (compact.length >= MIN_PDF_TEXT && pdf.scanPages.length === 0) {
      return {
        text: pdf.pages.join('\n\n'),
        pageCount: pdf.pageCount,
        method: 'pdf-text',
        methodHe: 'קריאת מסמך PDF',
      };
    }
    try {
      const targets = (pdf.scanPages.length > 0 ? pdf.scanPages : Array.from({ length: Math.min(pdf.pageCount, MAX_OCR_PAGES) }, (_, i) => i + 1)).slice(
        0,
        MAX_OCR_PAGES,
      );
      const sources = (
        await Promise.all(
          targets.map(async (page) => {
            const canvas = await renderPdfPage(file, page);
            return canvas ? { page, source: canvas } : null;
          }),
        )
      ).filter((row): row is { page: number; source: HTMLCanvasElement } => row != null);
      const ocrText = await ocrSources(sources);
      return {
        text: mergeOcrIntoPages(pdf.pages, ocrText),
        pageCount: pdf.pageCount,
        method: 'ocr',
        methodHe: 'קריאת מסמך סרוק במכשיר (עברית ואנגלית, בלי שליחת המסמך)',
      };
    } catch {
      if (compact.length >= MIN_PDF_TEXT) {
        return {
          text: pdf.pages.join('\n\n'),
          pageCount: pdf.pageCount,
          method: 'pdf-text',
          methodHe: 'קריאת מסמך PDF חלקית — חלק מהעמודים לא נקראו במלואם',
        };
      }
      throw new Error(
        'המסמך לא נקרא במלואו. העלו PDF דיגיטלי או קובץ Word. תוכן המסמך לא נשלח החוצה.',
      );
    }
  }

  throw new Error('סוג קובץ לא נתמך. העלו PDF, Word, טקסט או תמונת סריקה.');
}
