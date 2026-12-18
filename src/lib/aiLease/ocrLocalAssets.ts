/** Same-origin OCR assets. Document bytes never leave the browser. */

export const OCR_LANG_PATH = '/tessdata';
export const OCR_WORKER_PATH = '/tesseract/worker.min.js';
export const OCR_CORE_PATH = '/tesseract/core';

export const OCR_ASSET_SHA256: Record<string, string> = {
  '/tessdata/heb.traineddata.gz': 'd18b4db5beccd16b41cfc7f38b53f6bf614d256696560444dc78753fbab54f1e',
  '/tessdata/eng.traineddata.gz': 'ed350f3752f81ee8f38769edc14d92d997dababe23b565c59879372cc46a2468',
  '/tesseract/worker.min.js': 'aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc',
  '/tesseract/core/tesseract-core-simd-lstm.wasm':
    '66b601224a0c4a8977bc9d92dd39841189f9ca22cc4122fcd7208cdb0961eeef',
  '/tesseract/core/tesseract-core-lstm.wasm': '5db58ea4d1bd4256be81e8ae3b4fa226c4625dfba1850b1b3308dbf3700e9929',
};

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

export function looksLikeGzip(data: ArrayBuffer): boolean {
  const bytes = new Uint8Array(data);
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export function assertSameOriginAssetUrl(url: string, origin = typeof location !== 'undefined' ? location.origin : ''): void {
  if (!origin) return;
  const resolved = new URL(url, origin);
  if (resolved.origin !== origin) {
    throw new Error('קריאת המסמך נכשלה כי קובצי הקריאה אינם מהמקור המקומי.');
  }
}

export async function verifyLocalOcrAssets(
  fetchImpl: typeof fetch = fetch,
  origin = typeof location !== 'undefined' ? location.origin : '',
): Promise<void> {
  for (const [path, expected] of Object.entries(OCR_ASSET_SHA256)) {
    const url = origin ? `${origin}${path}` : path;
    assertSameOriginAssetUrl(url, origin || 'http://local.test');
    const res = await fetchImpl(url, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error('קריאת המסמך נכשלה כי קובץ קריאה מקומי חסר או פגום.');
    }
    const buf = await res.arrayBuffer();
    if (path.endsWith('.gz') && !looksLikeGzip(buf)) {
      throw new Error('קריאת המסמך נכשלה כי קובץ השפה הוגש פרוס במקום דחוס.');
    }
    const actual = await sha256Hex(buf);
    if (actual !== expected.toLowerCase()) {
      throw new Error(`קריאת המסמך נכשלה כי שלמות קובץ הקריאה לא אומתה (${path}).`);
    }
  }
}

export function localTesseractWorkerOptions() {
  return {
    langPath: OCR_LANG_PATH,
    workerPath: OCR_WORKER_PATH,
    corePath: OCR_CORE_PATH,
    gzip: true,
    cacheMethod: 'none' as const,
    workerBlobURL: false,
  };
}
