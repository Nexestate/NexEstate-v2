/** בדיקת נגינה בדפדפן לפני העלאה (לא המרה בשרת). */

const DEFAULT_PROBE_MS = 20_000;
const PUBLISH_PROBE_MS = 30_000;

export type VideoPlayabilityOutcome = 'ok' | 'decode_error' | 'timeout';

export type VideoPlayabilityResult = { outcome: VideoPlayabilityOutcome };

function videoLooksPlayable(video: HTMLVideoElement): boolean {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return true;
  return Number.isFinite(video.duration) && video.duration > 0;
}

export async function probeVideoFilePlayability(
  file: File,
  options?: { timeoutMs?: number },
): Promise<VideoPlayabilityResult> {
  if (typeof document === 'undefined') return { outcome: 'ok' };
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROBE_MS;
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (outcome: VideoPlayabilityOutcome) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      resolve({ outcome });
    };
    const timer = window.setTimeout(() => finish('timeout'), timeoutMs);
    const signalOk = () => {
      if (!videoLooksPlayable(video)) return;
      window.clearTimeout(timer);
      finish('ok');
    };
    video.onloadedmetadata = signalOk;
    video.onloadeddata = signalOk;
    video.oncanplay = signalOk;
    video.onerror = () => {
      window.clearTimeout(timer);
      finish('decode_error');
    };
    video.src = url;
  });
}

/** @deprecated השתמשו ב-probeVideoFilePlayability */
export async function probeVideoFilePlayable(file: File): Promise<boolean> {
  const r = await probeVideoFilePlayability(file);
  return r.outcome === 'ok';
}

export async function assertVideoFilesPlayableForPublish(files: File[]): Promise<string | null> {
  for (const file of files) {
    let result = await probeVideoFilePlayability(file, { timeoutMs: DEFAULT_PROBE_MS });
    if (result.outcome === 'decode_error') {
      return `הסרטון "${file.name}" לא ניתן לניגון בדפדפן (קודק או קובץ פגום).`;
    }
    if (result.outcome === 'timeout') {
      result = await probeVideoFilePlayability(file, { timeoutMs: PUBLISH_PROBE_MS });
      if (result.outcome === 'decode_error') {
        return `הסרטון "${file.name}" לא ניתן לניגון בדפדפן (קודק או קובץ פגום).`;
      }
      if (result.outcome === 'timeout') {
        return `לא הצלחנו לאמת ניגון של "${file.name}" לפני פרסום. בדקו MP4 (H.264) או המרו את הקובץ.`;
      }
    }
  }
  return null;
}