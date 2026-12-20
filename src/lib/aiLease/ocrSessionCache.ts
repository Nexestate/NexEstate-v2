/** In-browser OCR page cache for the active session (no PII leaves the device). */
export const LEASE_OCR_ENGINE_VERSION = 2;

const pageTextCache = new Map<string, string>();

export function ocrPageCacheKey(input: {
  contentHash: string;
  enhanced: boolean;
  page: number;
  renderWidth: number;
}): string {
  return `v${LEASE_OCR_ENGINE_VERSION}:${input.contentHash}:${input.enhanced ? 'e' : 'n'}:${input.page}:${input.renderWidth}`;
}

export function getCachedOcrPageText(key: string): string | null {
  return pageTextCache.get(key) ?? null;
}

export function setCachedOcrPageText(key: string, text: string): void {
  if (pageTextCache.size > 400) pageTextCache.clear();
  pageTextCache.set(key, text);
}

export function clearOcrSessionCache(): void {
  pageTextCache.clear();
}