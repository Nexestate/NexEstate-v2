/** Light cleanup for OCR snippets shown to users (not for parser input). */
export function cleanupOcrDisplayText(raw: string | null | undefined): string {
  if (!raw?.trim()) return '';
  return raw
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/\s*([.,;:])\s*/g, '$1 ')
    .replace(/([א-ת])\s+([א-ת])/g, '$1$2')
    .replace(/\s{2,}/g, ' ')
    .trim();
}