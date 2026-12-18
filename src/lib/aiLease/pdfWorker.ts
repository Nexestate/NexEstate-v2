import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/** Same-origin PDF.js worker URL. Works in Vite dev and production builds. */
export function resolvePdfWorkerSrc(url: string = pdfWorkerUrl): string {
  if (typeof url !== 'string' || !url.trim()) {
    throw new Error('קריאת המסמך נכשלה כי רכיב קריאת ה־PDF לא נטען.');
  }
  return url;
}
