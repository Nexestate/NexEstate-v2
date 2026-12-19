import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

function nodePdfWorkerSrc(legacy = false): string {
  const rel = legacy
    ? '../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'
    : '../../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
  return new URL(rel, import.meta.url).href;
}

export function isNodePdfRuntime(): boolean {
  const proc = (globalThis as { process?: { versions?: { node?: string } } }).process;
  return Boolean(proc?.versions?.node);
}

/** Same-origin PDF.js worker URL. Works in Vite dev, production builds, and local Node runners. */
export function resolvePdfWorkerSrc(url: string = pdfWorkerUrl): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) {
    throw new Error('קריאת המסמך נכשלה כי רכיב קריאת ה־PDF לא נטען.');
  }
  if (isNodePdfRuntime() && trimmed.startsWith('/@')) {
    return nodePdfWorkerSrc(true);
  }
  return trimmed;
}