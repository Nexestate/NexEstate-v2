import { inferUploadDocumentKind } from './documentKind';
import { localTesseractWorkerOptions, verifyLocalOcrAssets } from './ocrLocalAssets';

export type LocalExtractResult = {
  text: string;
  pageCount: number;
  method: 'pdf-text' | 'docx' | 'ocr' | 'plain' | 'json';
  methodHe: string;
};

const MIN_PDF_TEXT = 40;
const MAX_OCR_PAGES = 16;

async function extractPdfText(file: File): Promise<{ text: string; pageCount: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .trim();
    pages.push(`--- עמוד ${i} ---\n${line}`);
  }
  return { text: pages.join('\n\n'), pageCount: doc.numPages };
}

async function renderPdfPages(file: File): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const canvases: HTMLCanvasElement[] = [];
  const maxPages = Math.min(doc.numPages, MAX_OCR_PAGES);
  for (let i = 1; i <= maxPages; i += 1) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport }).promise;
    canvases.push(canvas);
  }
  return canvases;
}

async function ocrImages(sources: Array<File | HTMLCanvasElement>): Promise<string> {
  await verifyLocalOcrAssets();
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('heb+eng', 1, localTesseractWorkerOptions());
  try {
    const parts: string[] = [];
    for (let i = 0; i < sources.length; i += 1) {
      const result = await worker.recognize(sources[i]!);
      parts.push(`--- עמוד ${i + 1} ---\n${result.data.text.trim()}`);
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

export async function extractLeaseDocumentLocally(file: File): Promise<LocalExtractResult> {
  const kind = inferUploadDocumentKind(file.name);
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.txt')) {
    const text = await file.text();
    return { text, pageCount: 1, method: 'plain', methodHe: 'קריאת טקסט מקומית' };
  }

  if (lower.endsWith('.docx') || kind === 'docx') {
    const text = await extractDocx(file);
    if (!text.trim()) throw new Error('לא נמצא טקסט בקובץ ה-DOCX.');
    return { text, pageCount: 1, method: 'docx', methodHe: 'חילוץ DOCX מקומי' };
  }

  if (isImageFile(file.name) || kind === 'scan') {
    try {
      const text = isImageFile(file.name)
        ? await ocrImages([file])
        : await ocrImages(await renderPdfPages(file));
      if (!text.replace(/--- עמוד \d+ ---/g, '').trim()) {
        throw new Error('OCR מקומי לא החזיר טקסט.');
      }
      return {
        text,
        pageCount: text.split('--- עמוד').length - 1 || 1,
        method: 'ocr',
        methodHe: 'OCR מקומי במכשיר (עברית/אנגלית, בלי שליחת המסמך)',
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `לא ניתן לעבד סריקה במחשב זה. ${detail} העלו PDF דיגיטלי או DOCX. תוכן המסמך לא נשלח החוצה.`,
      );
    }
  }

  if (lower.endsWith('.pdf') || kind === 'pdf') {
    const pdf = await extractPdfText(file);
    const compact = pdf.text.replace(/--- עמוד \d+ ---/g, '').replace(/\s+/g, '');
    if (compact.length >= MIN_PDF_TEXT) {
      return { ...pdf, method: 'pdf-text', methodHe: 'חילוץ טקסט מ-PDF' };
    }
    try {
      const ocrText = await ocrImages(await renderPdfPages(file));
      return {
        text: ocrText,
        pageCount: pdf.pageCount,
        method: 'ocr',
        methodHe: 'OCR מקומי על PDF סרוק (עברית/אנגלית, בלי שליחת המסמך)',
      };
    } catch {
      throw new Error(
        'ה-PDF לא מכיל שכבת טקסט מספקת, ו-OCR מקומי לא הושלם. העלו מסמך דיגיטלי. תוכן המסמך לא נשלח החוצה.',
      );
    }
  }

  throw new Error('סוג קובץ לא נתמך. העלו PDF, DOCX, TXT או תמונת סריקה.');
}
